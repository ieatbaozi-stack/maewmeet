"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { callApiRaw } from "@/components/account/api";
import { currentSubscription, currentSupport, isStandalone, putSubscription, registerWorker } from "./push-client";
import { parsePushServer, sameKey, urlBase64ToBytes, viewFor, type PushServer, type PushSupport, type PushView } from "./push-model";

/**
 * Web Push ของเครื่องนี้ (ADR 0018 §2) — อยู่ใน shell หลังล็อกอิน (src/app/(app)/layout.tsx) จึงทำงานทุกครั้งที่เปิดแอป:
 *  1) มี env (ได้ VAPID public key จาก server component) + เบราว์เซอร์รองรับ → ลงทะเบียน /sw.js
 *  2) มี subscription อยู่แล้ว + สิทธิ์ granted → PUT upsert (ผูก session ปัจจุบัน) · คีย์ไม่ตรงกับ env → unsubscribe แล้ว subscribe ใหม่
 *  3) การ์ดใน /me และแถบชวนในหน้าหลักใช้สถานะเดียวกันผ่าน usePush()
 * ปุ่มเปิด: requestPermission() ถูกเรียกทันทีในการแตะ (ห้าม await อะไรก่อน — iOS/Safari) แล้ว subscribe · 'default' ไม่ถือว่าล้ม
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
  patchServer: () => undefined,
  reregister: async () => false,
};

const PushContext = createContext<PushContextValue>(UNAVAILABLE);
export const usePush = (): PushContextValue => useContext(PushContext);

export function PushProvider({ vapidPublicKey, children }: { vapidPublicKey: string | null; children: ReactNode }) {
  const keyBytes = useMemo(() => (vapidPublicKey ? urlBase64ToBytes(vapidPublicKey) : null), [vapidPublicKey]);
  const [view, setView] = useState<PushView>("checking");
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [error, setError] = useState<PushError | null>(null);
  const [server, setServer] = useState<PushServer | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [awaitingGrant, setAwaitingGrant] = useState(false);
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const viewRef = useRef<PushView>("checking");
  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  const reload = useCallback(async (): Promise<PushServer | null> => {
    const res = await callApiRaw<unknown>("/api/me/push", { method: "GET" });
    if (!aliveRef.current || !res.ok) return null;
    const next = parsePushServer(res.data);
    if (next) setServer(next);
    return next;
  }, []);

  /** สมัคร (หรือใช้ของเดิมถ้าคีย์ตรง) + ส่งให้เซิร์ฟเวอร์ — ล้ม = throw (ผู้เรียกแปลงเป็นข้อความ) */
  const subscribeAndRegister = useCallback(async (): Promise<void> => {
    if (!keyBytes) throw new Error("no-key");
    const reg = regRef.current ?? (await registerWorker());
    if (!reg) throw new Error("no-worker");
    regRef.current = reg;
    let sub = await currentSubscription(reg);
    if (sub && !sameKey(sub.options.applicationServerKey, keyBytes)) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
    const fresh = sub === null;
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes as BufferSource });
    const res = await putSubscription(sub);
    if (!res.ok) {
      if (fresh) await sub.unsubscribe().catch(() => false); // เซิร์ฟเวอร์ไม่รับ = ไม่ทิ้ง subscription กำพร้าไว้ในเครื่อง
      throw new Error("register-failed");
    }
  }, [keyBytes]);

  // เปิดแอป: ตรวจรองรับ → ลงทะเบียน worker → upsert subscription ที่มีอยู่ (เลื่อนไป callback เพื่อไม่ setState ซิงก์ใน effect)
  useEffect(() => {
    aliveRef.current = true;
    if (!keyBytes) return () => undefined;
    const first = setTimeout(() => {
      void (async () => {
        const sup = currentSupport();
        setSupport(sup);
        setStandalone(isStandalone());
        if (sup !== "ok") {
          setView(sup);
          return;
        }
        const reg = await registerWorker();
        if (!aliveRef.current) return;
        regRef.current = reg;
        if (!reg) {
          setView("unsupported");
          return;
        }
        const permission = Notification.permission;
        let sub = await currentSubscription(reg);
        if (permission === "granted" && sub) {
          try {
            await subscribeAndRegister(); // คีย์เปลี่ยน → สมัครใหม่ · ปกติ = PUT upsert อย่างเดียว
            sub = await currentSubscription(reg);
          } catch {
            sub = await currentSubscription(reg); // upsert ไม่สำเร็จรอบนี้: คงสถานะตามจริงของเบราว์เซอร์ ลองใหม่ตอนเปิดแอปครั้งหน้า
          }
        }
        if (!aliveRef.current) return;
        setView(viewFor(permission, sub !== null));
        void reload();
      })();
    }, 0);
    return () => {
      clearTimeout(first);
      aliveRef.current = false;
    };
  }, [keyBytes, reload, subscribeAndRegister]);

  // กลับมาที่แท็บ: ผู้ใช้อาจเปลี่ยนสิทธิ์ในตั้งค่าเครื่อง → อ่านสถานะจริงใหม่ (ไม่แตะระหว่างกำลังเปิด)
  useEffect(() => {
    if (!keyBytes) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible" || !regRef.current || viewRef.current === "enabling" || viewRef.current === "checking") return;
      const permission = Notification.permission;
      void currentSubscription(regRef.current).then((sub) => {
        if (aliveRef.current) setView((v) => (v === "enabling" ? v : viewFor(permission, sub !== null)));
      });
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [keyBytes]);

  // requestPermission() คืน 'default' (กล่องหมดเวลา) ไม่ใช่ความล้มเหลว → รอสิทธิ์เปลี่ยนเป็น granted แล้วสมัครต่อ (ADR 0018 §2 [C1])
  useEffect(() => {
    if (!awaitingGrant || !keyBytes) return;
    let status: PermissionStatus | null = null;
    let cancelled = false;
    const onChange = () => {
      if (!status || cancelled) return;
      if (status.state === "denied") {
        setAwaitingGrant(false);
        setView("blocked");
      } else if (status.state === "granted") {
        setAwaitingGrant(false);
        setView("enabling");
        subscribeAndRegister()
          .then(() => {
            if (!aliveRef.current) return;
            setView("on");
            void reload();
          })
          .catch(() => {
            if (!aliveRef.current) return;
            setError("subscribe");
            setView("off");
          });
      }
    };
    navigator.permissions
      ?.query({ name: "notifications" })
      .then((s) => {
        if (cancelled) return;
        status = s;
        s.addEventListener("change", onChange);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      status?.removeEventListener("change", onChange);
    };
  }, [awaitingGrant, keyBytes, reload, subscribeAndRegister]);

  const enable = useCallback(async (): Promise<void> => {
    if (!keyBytes || busyRef.current) return;
    busyRef.current = true;
    setError(null);
    setView("enabling");
    try {
      // ต้องเรียกทันทีในการแตะ — ห้าม await fetch/อย่างอื่นก่อนบรรทัดนี้ (iOS/Safari ไม่ยอมให้ขอสิทธิ์นอกการแตะ)
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setView("blocked");
        return;
      }
      if (permission !== "granted") {
        setView("off");
        setAwaitingGrant(true); // 'default' = ผู้ใช้ยังไม่ตัดสินใจ/กล่องหมดเวลา · ไม่ใช่ error
        return;
      }
      await subscribeAndRegister();
      if (!aliveRef.current) return;
      setView("on");
      void reload();
    } catch {
      if (!aliveRef.current) return;
      setError("subscribe");
      setView(Notification.permission === "denied" ? "blocked" : "off");
    } finally {
      busyRef.current = false;
    }
  }, [keyBytes, reload, subscribeAndRegister]);

  const disable = useCallback(async (): Promise<boolean> => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setDisabling(true);
    setError(null);
    try {
      const sub = await currentSubscription(regRef.current);
      const latest = (await reload()) ?? server;
      await sub?.unsubscribe().catch(() => false);
      const mine = latest?.devices.find((d) => d.isThisSession);
      if (mine) {
        const res = await callApiRaw<unknown>(`/api/me/push/subscription/${encodeURIComponent(mine.id)}`, { method: "DELETE", body: {} });
        // 404 = เซิร์ฟเวอร์ไม่มีแถวนี้แล้ว (ลบจากเครื่องอื่น/ถูกล้าง) ถือว่าเรียบร้อย
        if (!res.ok && !(res.kind === "api" && res.status === 404)) throw new Error("delete-failed");
      }
      if (!aliveRef.current) return false;
      setView(viewFor(Notification.permission, false));
      void reload();
      return true;
    } catch {
      if (aliveRef.current) {
        setError("generic");
        const sub = await currentSubscription(regRef.current);
        setView(viewFor(Notification.permission, sub !== null));
      }
      return false;
    } finally {
      busyRef.current = false;
      if (aliveRef.current) setDisabling(false);
    }
  }, [reload, server]);

  const reregister = useCallback(async (): Promise<boolean> => {
    try {
      await subscribeAndRegister();
      void reload();
      return true;
    } catch {
      return false;
    }
  }, [reload, subscribeAndRegister]);

  const patchServer = useCallback((fn: (s: PushServer) => PushServer) => setServer((s) => (s ? fn(s) : s)), []);

  const value = useMemo<PushContextValue>(
    () =>
      keyBytes
        ? { view, support, standalone, error, server, disabling, enable, disable, reload, patchServer, reregister }
        : UNAVAILABLE,
    [keyBytes, view, support, standalone, error, server, disabling, enable, disable, reload, patchServer, reregister],
  );
  return <PushContext.Provider value={value}>{children}</PushContext.Provider>;
}
