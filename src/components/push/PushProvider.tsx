"use client";

import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { callApiRaw } from "@/components/account/api";
import { currentSubscription, currentSupport, isStandalone, putSubscription, registerWorker } from "./push-client";
import { parsePushServer, sameKey, urlBase64ToBytes, viewFor, type PushServer, type PushSupport, type PushView } from "./push-model";

/**
 * Web Push ของเครื่องนี้ (ADR 0018 §2) — อยู่ใน shell หลังล็อกอิน (src/app/(app)/layout.tsx) จึงทำงานทุกครั้งที่เปิดแอป:
 *  1) มี env (ได้ VAPID public key จาก server component) + เบราว์เซอร์รองรับ → ลงทะเบียน /sw.js
 *  2) มี subscription อยู่แล้ว + สิทธิ์ granted → PUT upsert (ผูก session ปัจจุบัน) · คีย์ไม่ตรงกับ env → unsubscribe แล้ว subscribe ใหม่
 *  3) การ์ดใน /me และแถบชวนในหน้าหลักใช้สถานะเดียวกันผ่าน usePush()
 * ปุ่มเปิด: requestPermission() ถูกเรียกทันทีในการแตะ (ห้าม await อะไรก่อน — iOS/Safari) แล้ว subscribe · 'default' ไม่ถือว่าล้ม
 *
 * ใช้ external store + useSyncExternalStore แทน useState ใน PushProvider:
 * PushProvider ครอบ {children} เหนือขอบเขต <Suspense> ของ loading.tsx — ถ้าเปลี่ยน context value ระหว่างที่หน้ายังเป็น
 * React 19 DehydratedFragment จะกระตุ้น propagateContextChanges แล้วทำให้ hydration bail-out เหลือโหนด SSR ค้างใน DOM
 * การส่ง store reference คงที่ผ่าน context ทำให้เฉพาะคอมโพเนนต์ที่เรียก usePush() เท่านั้นที่ re-render เมื่อสถานะเปลี่ยน
 */

export type PushError = "generic" | "subscribe";

export interface PushContextValue {
  view: PushView;
  support: PushSupport | null;
  /** เปิดจากไอคอนหน้าจอโฮม */
  standalone: boolean;
  error: PushError | null;
  /** ข้อมูลจากเซิร์ฟเวอร์ (เครื่องที่ลงทะเบียน + สวิตช์ซ่อนรายละเอียด) · null = ยังไม่โหลด/โหลดไม่ได้ */
  server: PushServer | null;
  /** กำลังปิดบนเครื่องนี้ */
  disabling: boolean;
  enable: () => Promise<void>;
  /** ปิดบนเครื่องนี้: unsubscribe ในเบราว์เซอร์ + ลบแถวของเครื่องนี้ที่เซิร์ฟเวอร์ */
  disable: () => Promise<boolean>;
  reload: () => Promise<PushServer | null>;
  patchServer: (fn: (s: PushServer) => PushServer) => void;
  /** ลงทะเบียนเครื่องนี้ซ้ำ (ใช้ก่อนส่งทดสอบถ้าเซิร์ฟเวอร์ยังไม่รู้จักเครื่องนี้) */
  reregister: () => Promise<boolean>;
}

export interface PushStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => PushContextValue;
  getServerSnapshot: () => PushContextValue;
  start: () => () => void;
}

interface PushState {
  view: PushView;
  support: PushSupport | null;
  standalone: boolean;
  error: PushError | null;
  server: PushServer | null;
  disabling: boolean;
}

const NOOP = () => undefined;
const NOOP_ASYNC = async () => undefined;
const UNAVAILABLE: PushContextValue = {
  view: "unavailable",
  support: null,
  standalone: false,
  error: null,
  server: null,
  disabling: false,
  enable: NOOP_ASYNC,
  disable: async () => false,
  reload: async () => null,
  patchServer: NOOP,
  reregister: async () => false,
};

const UNAVAILABLE_STORE: PushStore = {
  subscribe: () => NOOP,
  getSnapshot: () => UNAVAILABLE,
  getServerSnapshot: () => UNAVAILABLE,
  start: () => NOOP,
};

export function createPushStore(vapidPublicKey: string | null): PushStore {
  const keyBytes = vapidPublicKey ? urlBase64ToBytes(vapidPublicKey) : null;
  if (!keyBytes) return UNAVAILABLE_STORE;

  const state: PushState = {
    view: "checking",
    support: null,
    standalone: false,
    error: null,
    server: null,
    disabling: false,
  };

  const listeners = new Set<() => void>();
  let reg: ServiceWorkerRegistration | null = null;
  let busy = false;
  let alive = true;
  let stopWatch: (() => void) | null = null;

  const stopPermissionWatch = (): void => {
    if (!stopWatch) return;
    const stop = stopWatch;
    stopWatch = null;
    stop();
  };

  const reload = async (): Promise<PushServer | null> => {
    const res = await callApiRaw<unknown>("/api/me/push", { method: "GET" });
    if (!alive || !res.ok) return null;
    const next = parsePushServer(res.data);
    if (next) update({ server: next });
    return next;
  };

  /** สมัคร (หรือใช้ของเดิมถ้าคีย์ตรง) + ส่งให้เซิร์ฟเวอร์ — ล้ม = throw (ผู้เรียกแปลงเป็นข้อความ) */
  const subscribeAndRegister = async (): Promise<void> => {
    const workerReg = reg ?? (await registerWorker());
    if (!workerReg) throw new Error("no-worker");
    reg = workerReg;
    let sub = await currentSubscription(workerReg);
    if (sub && !sameKey(sub.options.applicationServerKey, keyBytes)) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
    const fresh = sub === null;
    sub ??= await workerReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes as BufferSource });
    const res = await putSubscription(sub);
    if (!res.ok) {
      if (fresh) await sub.unsubscribe().catch(() => false); // เซิร์ฟเวอร์ไม่รับ = ไม่ทิ้ง subscription กำพร้าไว้ในเครื่อง
      throw new Error("register-failed");
    }
  };

  // requestPermission() คืน 'default' (กล่องหมดเวลา) ไม่ใช่ความล้มเหลว → รอสิทธิ์เปลี่ยนเป็น granted แล้วสมัครต่อ (ADR 0018 §2 [C1])
  const watchPermission = (): void => {
    stopPermissionWatch();
    if (!alive || typeof navigator === "undefined" || !navigator.permissions?.query) return;
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const cleanup = () => {
      cancelled = true;
      status?.removeEventListener("change", onChange);
      status = null;
      if (stopWatch === cleanup) stopWatch = null;
    };
    const onChange = () => {
      if (!status || cancelled || !alive) return;
      if (status.state === "denied") {
        cleanup();
        update({ view: "blocked" });
      } else if (status.state === "granted") {
        cleanup();
        update({ view: "enabling" });
        subscribeAndRegister()
          .then(() => {
            if (!alive) return;
            update({ view: "on" });
            void reload();
          })
          .catch(() => {
            if (!alive) return;
            update({ error: "subscribe", view: "off" });
          });
      }
    };
    stopWatch = cleanup;
    navigator.permissions
      .query({ name: "notifications" })
      .then((s) => {
        if (cancelled || !alive) return;
        status = s;
        s.addEventListener("change", onChange);
      })
      .catch(() => {
        if (stopWatch === cleanup) stopWatch = null;
      });
  };

  const enable = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    stopPermissionWatch();
    update({ error: null, view: "enabling" });
    try {
      // ต้องเรียกทันทีในการแตะ — ห้าม await fetch/อย่างอื่นก่อนบรรทัดนี้ (iOS/Safari ไม่ยอมให้ขอสิทธิ์นอกการแตะ)
      const permission = await Notification.requestPermission();
      if (!alive) return;
      if (permission === "denied") {
        update({ view: "blocked" });
        return;
      }
      if (permission !== "granted") {
        update({ view: "off" });
        watchPermission(); // 'default' = ผู้ใช้ยังไม่ตัดสินใจ/กล่องหมดเวลา · ไม่ใช่ error
        return;
      }
      await subscribeAndRegister();
      if (!alive) return;
      update({ view: "on" });
      void reload();
    } catch {
      if (!alive) return;
      update({ error: "subscribe", view: Notification.permission === "denied" ? "blocked" : "off" });
    } finally {
      busy = false;
    }
  };

  const disable = async (): Promise<boolean> => {
    if (busy) return false;
    busy = true;
    update({ disabling: true, error: null });
    try {
      const sub = await currentSubscription(reg);
      const latest = (await reload()) ?? state.server;
      await sub?.unsubscribe().catch(() => false);
      const mine = latest?.devices.find((d) => d.isThisSession);
      if (mine) {
        const res = await callApiRaw<unknown>(`/api/me/push/subscription/${encodeURIComponent(mine.id)}`, { method: "DELETE", body: {} });
        // 404 = เซิร์ฟเวอร์ไม่มีแถวนี้แล้ว (ลบจากเครื่องอื่น/ถูกล้าง) ถือว่าเรียบร้อย
        if (!res.ok && !(res.kind === "api" && res.status === 404)) throw new Error("delete-failed");
      }
      if (!alive) return false;
      update({ view: viewFor(Notification.permission, false) });
      void reload();
      return true;
    } catch {
      if (alive) {
        update({ error: "generic" });
        const sub = await currentSubscription(reg);
        if (alive) update({ view: viewFor(Notification.permission, sub !== null) });
      }
      return false;
    } finally {
      busy = false;
      if (alive) update({ disabling: false });
    }
  };

  const reregister = async (): Promise<boolean> => {
    try {
      await subscribeAndRegister();
      if (alive) void reload();
      return true;
    } catch {
      return false;
    }
  };

  const patchServer = (fn: (s: PushServer) => PushServer): void => {
    if (!state.server) return;
    update({ server: fn(state.server) });
  };

  const buildSnapshot = (): PushContextValue => ({
    view: state.view,
    support: state.support,
    standalone: state.standalone,
    error: state.error,
    server: state.server,
    disabling: state.disabling,
    enable,
    disable,
    reload,
    patchServer,
    reregister,
  });

  const serverSnapshot: PushContextValue = buildSnapshot();
  let snapshot: PushContextValue = serverSnapshot;

  const update = (patch: Partial<PushState>): void => {
    let changed = false;
    if ("view" in patch && patch.view !== undefined && !Object.is(state.view, patch.view)) {
      state.view = patch.view;
      changed = true;
    }
    if ("support" in patch && patch.support !== undefined && !Object.is(state.support, patch.support)) {
      state.support = patch.support;
      changed = true;
    }
    if ("standalone" in patch && patch.standalone !== undefined && !Object.is(state.standalone, patch.standalone)) {
      state.standalone = patch.standalone;
      changed = true;
    }
    if ("error" in patch && patch.error !== undefined && !Object.is(state.error, patch.error)) {
      state.error = patch.error;
      changed = true;
    }
    if ("server" in patch && patch.server !== undefined && !Object.is(state.server, patch.server)) {
      state.server = patch.server;
      changed = true;
    }
    if ("disabling" in patch && patch.disabling !== undefined && !Object.is(state.disabling, patch.disabling)) {
      state.disabling = patch.disabling;
      changed = true;
    }
    if (!changed) return;
    snapshot = buildSnapshot();
    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  // เปิดแอป: ตรวจรองรับ → ลงทะเบียน worker → upsert subscription ที่มีอยู่ · กลับมาที่แท็บ → อ่านสถานะสิทธิ์จริงใหม่
  const start = (): (() => void) => {
    alive = true;
    let active = true;
    const isCurrent = () => alive && active;

    const first = setTimeout(() => {
      void (async () => {
        if (!isCurrent()) return;
        const sup = currentSupport();
        const sa = isStandalone();
        if (sup !== "ok") {
          update({ support: sup, standalone: sa, view: sup });
          return;
        }
        update({ support: sup, standalone: sa });
        const workerReg = await registerWorker();
        if (!isCurrent()) return;
        reg = workerReg;
        if (!workerReg) {
          update({ view: "unsupported" });
          return;
        }
        const permission = Notification.permission;
        let sub = await currentSubscription(workerReg);
        if (!isCurrent()) return;
        if (permission === "granted" && sub) {
          try {
            await subscribeAndRegister(); // คีย์เปลี่ยน → สมัครใหม่ · ปกติ = PUT upsert อย่างเดียว
            sub = await currentSubscription(workerReg);
          } catch {
            sub = await currentSubscription(workerReg); // upsert ไม่สำเร็จรอบนี้: คงสถานะตามจริงของเบราว์เซอร์ ลองใหม่ตอนเปิดแอปครั้งหน้า
          }
        }
        if (!isCurrent()) return;
        update({ view: viewFor(permission, sub !== null) });
        void reload();
      })();
    }, 0);

    // กลับมาที่แท็บ: ผู้ใช้อาจเปลี่ยนสิทธิ์ในตั้งค่าเครื่อง → อ่านสถานะจริงใหม่ (ไม่แตะระหว่างกำลังเปิด)
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !reg || state.view === "enabling" || state.view === "checking") return;
      const permission = Notification.permission;
      void currentSubscription(reg).then((sub) => {
        if (isCurrent() && state.view !== "enabling") update({ view: viewFor(permission, sub !== null) });
      });
    };
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      active = false;
      clearTimeout(first);
      document.removeEventListener("visibilitychange", onVisible);
      stopPermissionWatch();
      alive = false;
    };
  };

  return {
    subscribe,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    start,
  };
}

const PushContext = createContext<PushStore>(UNAVAILABLE_STORE);

export function usePush(): PushContextValue {
  const store = useContext(PushContext);
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
}

export function PushProvider({ vapidPublicKey, children }: { vapidPublicKey: string | null; children: ReactNode }) {
  const store = useMemo(() => createPushStore(vapidPublicKey), [vapidPublicKey]);
  useEffect(() => store.start(), [store]);
  return <PushContext.Provider value={store}>{children}</PushContext.Provider>;
}
