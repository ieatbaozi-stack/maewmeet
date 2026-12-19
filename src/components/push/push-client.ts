/**
 * Web Push ฝั่งเบราว์เซอร์ — ตัวช่วยที่แตะ navigator/Notification/localStorage (ADR 0018 §2)
 * ไม่ log endpoint/คีย์ (กฎ 7) · ทุกฟังก์ชันไม่ throw (ล้ม = ผลว่าง/false) ยกเว้นที่ระบุ · ตรรกะล้วนอยู่ push-model.ts
 */
import { callApiRaw, type RawResult } from "@/components/account/api";
import { detectSupport, PUSH_PROMPT_KEY, type PushSupport } from "./push-model";

export const SW_URL = "/sw.js";

export function currentSupport(): PushSupport {
  const nav = window.navigator;
  return detectSupport(
    {
      hasServiceWorker: "serviceWorker" in nav,
      hasPushManager: "PushManager" in window,
      hasNotification: "Notification" in window,
      userAgent: nav.userAgent,
      maxTouchPoints: nav.maxTouchPoints ?? 0,
    },
    isStandalone(),
  );
}

/** เปิดจากไอคอนหน้าจอโฮม (display-mode: standalone · iOS: navigator.standalone) */
export function isStandalone(): boolean {
  try {
    if ((window.navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
    return window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

/** ลงทะเบียน service worker (ไม่ cache ไฟล์ sw.js) แล้วรอจน active · ล้ม = null */
export async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    await navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function currentSubscription(reg: ServiceWorkerRegistration | null): Promise<PushSubscription | null> {
  try {
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch {
    return null;
  }
}

/** PUT upsert เครื่องนี้ (ผูก session ปัจจุบันที่เซิร์ฟเวอร์) — ส่ง subscription.toJSON() ตามที่ API กำหนด */
export function putSubscription(sub: PushSubscription): Promise<RawResult<unknown>> {
  return callApiRaw<unknown>("/api/me/push/subscription", { method: "PUT", body: sub.toJSON() });
}

/**
 * ออกจากระบบ: ปิดแจ้งเตือนที่ค้างในถาด + ยกเลิก subscription ของเบราว์เซอร์แบบ best-effort — มี timeout สั้น ไม่บล็อกการออก (ADR 0018 §2)
 * เซิร์ฟเวอร์ลบแถวเองด้วย cascade ของ session อยู่แล้ว · ไม่มี service worker/ไม่มี subscription = จบทันที
 */
export async function unsubscribeBestEffort(timeoutMs = 1500): Promise<void> {
  const work = (async () => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    // S1: ปิดแจ้งเตือนที่ยังค้างในถาดของเครื่องก่อน (ข้อความของบัญชีเดิมต้องไม่ค้างหลังออกจากระบบ) — ล้มก็ไม่กระทบขั้นถัดไป
    await reg?.getNotifications().then((list) => list.forEach((n) => n.close())).catch(() => undefined);
    const sub = await reg?.pushManager?.getSubscription();
    await sub?.unsubscribe();
  })().catch(() => undefined);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  await Promise.race([work, limit]);
  clearTimeout(timer);
}

// ───────── แถบชวน: จำว่าปิดแล้ว (localStorage ของเครื่อง) ─────────
let dismissedInMemory = false;
const listeners = new Set<() => void>();

export function readPromptDismissed(): boolean {
  if (dismissedInMemory) return true;
  try {
    return window.localStorage.getItem(PUSH_PROMPT_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissPrompt(): void {
  dismissedInMemory = true;
  try {
    window.localStorage.setItem(PUSH_PROMPT_KEY, "1");
  } catch {
    /* เขียนไม่ได้ (โหมดส่วนตัว): ซ่อนในเซสชันนี้พอ */
  }
  for (const l of listeners) l();
}

export function subscribePromptFlag(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
