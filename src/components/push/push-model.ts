/**
 * Web Push ฝั่งหน้าจอ — ตรรกะล้วน (ไม่แตะเบราว์เซอร์) · ADR 0018 §2 · docs/design/WEB_PUSH_UI.md
 * ทดสอบที่ tests/ui/push-model.test.ts · ส่วนที่แตะเบราว์เซอร์อยู่ใน push-client.ts
 */

/** สถานะที่การ์ดแสดง (data-state) — แสดงทีละสถานะ · unavailable = ไม่มี env (ไม่เรนเดอร์การ์ดเลย) */
export type PushView = "unavailable" | "checking" | "ios-install" | "unsupported" | "off" | "enabling" | "on" | "blocked";

export type PushSupport = "ok" | "ios-install" | "unsupported";

export interface SupportEnv {
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  hasNotification: boolean;
  userAgent: string;
  maxTouchPoints: number;
}

/** iPhone/iPad/iPod (รวม iPadOS ที่ UA เป็น Macintosh + จอสัมผัส) */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /\b(iPhone|iPad|iPod)\b/.test(userAgent) || (/\bMacintosh\b/.test(userAgent) && maxTouchPoints > 1);
}

/**
 * รองรับ push ไหม: มีครบ 3 อย่าง = ok · ไม่มีบน iPhone/iPad (Safari ที่ยังไม่ติดตั้งลงหน้าจอโฮมไม่มี PushManager) = ชวนติดตั้ง · อื่น ๆ = ไม่รองรับ
 * (iOS ที่ติดตั้งแล้วแต่เก่ากว่า 16.4 ก็ไม่มี PushManager → ขั้นตอนติดตั้งยังไม่ช่วย แต่ไม่มีวิธีแยกจาก UA ที่เชื่อถือได้ → ชี้ขั้นตอนติดตั้งไว้ก่อน)
 */
export function detectSupport(e: SupportEnv, standalone: boolean): PushSupport {
  if (e.hasServiceWorker && e.hasPushManager && e.hasNotification) return "ok";
  if (isIosDevice(e.userAgent, e.maxTouchPoints) && !standalone) return "ios-install";
  return "unsupported";
}

/** สถานะเริ่มต้นหลังรู้ผลตรวจเบราว์เซอร์ */
export function viewFor(permission: NotificationPermission, hasSubscription: boolean): "off" | "on" | "blocked" {
  if (permission === "denied") return "blocked";
  return permission === "granted" && hasSubscription ? "on" : "off";
}

// ───────── คีย์ VAPID ─────────

/** base64url → ไบต์ (applicationServerKey) — ผิดรูป = null */
export function urlBase64ToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const pad = "=".repeat((4 - (value.length % 4)) % 4);
  const b64 = (value + pad).replace(/-/g, "+").replace(/_/g, "/");
  try {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** applicationServerKey ของ subscription ตรงกับคีย์ปัจจุบันไหม — ไม่รู้คีย์ของ subscription (null) ถือว่าไม่ตรง ให้สมัครใหม่ */
export function sameKey(a: ArrayBuffer | ArrayBufferView | null | undefined, expected: Uint8Array): boolean {
  if (!a) return false;
  const bytes = ArrayBuffer.isView(a) ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : new Uint8Array(a);
  if (bytes.length !== expected.length) return false;
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== expected[i]) return false;
  return true;
}

// ───────── ข้อมูลจาก API (/api/me/push) ─────────

export interface PushDevice {
  id: string;
  createdAt: number;
  lastSuccessAt: number | null;
  isThisSession: boolean;
}
export interface PushServer {
  preview: "full" | "hidden";
  devices: PushDevice[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** แปลง {data} ของ GET /api/me/push — รูปผิด = null (ไม่เดา) */
export function parsePushServer(data: unknown): PushServer | null {
  if (!isRecord(data) || (data.preview !== "full" && data.preview !== "hidden") || !Array.isArray(data.devices)) return null;
  const devices: PushDevice[] = [];
  for (const d of data.devices) {
    if (!isRecord(d) || typeof d.id !== "string" || typeof d.createdAt !== "number") return null;
    devices.push({
      id: d.id,
      createdAt: d.createdAt,
      lastSuccessAt: typeof d.lastSuccessAt === "number" ? d.lastSuccessAt : null,
      isThisSession: d.isThisSession === true,
    });
  }
  return { preview: data.preview, devices };
}

/** เครื่องนี้ (session นี้) ไว้บนสุด แล้วเรียงใหม่→เก่า */
export function sortDevices(devices: readonly PushDevice[]): PushDevice[] {
  return [...devices].sort((a, b) => Number(b.isThisSession) - Number(a.isThisSession) || b.createdAt - a.createdAt);
}

/** รายการเครื่อง: เครื่องเดียว = ไม่ต้องมีหัวข้อ (UI) · ≥ 2 = มีหัวข้อ */
export const showDevicesTitle = (count: number): boolean => count >= 2;

// ───────── แถบชวน (D4) ─────────

/** จำการปิดแถบชวนใน localStorage ของเครื่อง (ไม่ผูกบัญชี · ADR 0018 §2 [A]) */
export const PUSH_PROMPT_KEY = "mm_push_prompt_dismissed";

export interface PromptEnv {
  /** มี env VAPID (ได้ public key จาก server component) */
  available: boolean;
  /** display-mode: standalone (หรือ navigator.standalone บน iOS) */
  standalone: boolean;
  support: PushSupport;
  view: PushView;
  dismissed: boolean;
}

/** แถบชวน: เฉพาะ standalone + รองรับ + ยังไม่เปิด (off) + ไม่เคยปิด · blocked/unsupported/ไม่มี env = ไม่แสดง */
export function shouldShowPrompt(e: PromptEnv): boolean {
  return e.available && e.standalone && e.support === "ok" && (e.view === "off" || e.view === "enabling") && !e.dismissed;
}
