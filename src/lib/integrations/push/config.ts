// ค่าตั้งช่องทาง Web Push — ADR 0018 §1/§8: ไม่มี env = ช่องทางปิดเงียบ (แบบ lineConfig) · ครบ 3 ค่าเท่านั้นจึงเปิด (env.ts ตรวจรูป/คู่คีย์แล้ว)
// private key อยู่ใน env เท่านั้น ห้าม log (กฎ 7) · public key ไม่ลับ ส่งให้ client ผ่าน server component (ไม่ใช้ NEXT_PUBLIC_)
import { createHash } from 'node:crypto';
import { getEnv, type Env } from '@/lib/shared/env';

export type VapidConfig = {
  readonly publicKey: string;
  readonly privateKey: string;
  readonly subject: string;
  /** fingerprint ของ public key (เก็บใน push_subscription.vapid_key_fp — ตรวจตอนหมุนคีย์) */
  readonly keyFingerprint: string;
};

/** SHA-256 ของไบต์ public key (hex 32 ตัวแรก) — ไม่ลับ ไม่ย้อนเป็นคีย์ได้ */
export function vapidKeyFingerprint(publicKey: string): string {
  return createHash('sha256').update(Buffer.from(publicKey, 'base64url')).digest('hex').slice(0, 32);
}

export function vapidConfig(env: Env): VapidConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY;
  const privateKey = env.VAPID_PRIVATE_KEY;
  const subject = env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject, keyFingerprint: vapidKeyFingerprint(publicKey) };
}

/** ช่องทางเปิดไหม (มี env ครบ) */
export function webPushAvailable(): boolean {
  return vapidConfig(getEnv()) !== null;
}

/**
 * สำหรับ server component (การ์ดใน /me · แถบชวน D4): VAPID public key (base64url) หรือ null = ช่องทางปิด → ไม่แสดงการ์ด
 * ส่งเป็น prop ให้ client component เพื่อเรียก pushManager.subscribe ได้ทันทีในการแตะ (ADR 0018 §2 — ห้าม await fetch ก่อน subscribe)
 */
export function getVapidPublicKey(): string | null {
  return vapidConfig(getEnv())?.publicKey ?? null;
}
