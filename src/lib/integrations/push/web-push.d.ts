// ชนิดของส่วนที่ใช้จากไลบรารี web-push 4.x (ESM · ไม่มี .d.ts ในแพ็กเกจ) — ใช้เข้ารหัส RFC 8291 + สร้าง VAPID JWT RFC 8292 เท่านั้น (ไม่เขียนคริปโตเอง · ADR 0018)
// การส่ง HTTP ทำเองใน client.ts (fetch · ไม่ตาม redirect · timeout · inject ได้ในเทสต์)
declare module 'web-push' {
  export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };
  export type RequestOptions = {
    headers?: Record<string, string>;
    vapidDetails?: null;
    TTL?: number;
    urgency?: 'very-low' | 'low' | 'normal' | 'high';
    topic?: string;
    contentEncoding?: 'aes128gcm';
  };
  export type RequestDetails = {
    method: 'POST';
    headers: Record<string, string | number>;
    body: Buffer | null;
    endpoint: string;
  };
  export function generateRequestDetails(subscription: PushSubscriptionInput, payload: string | Buffer | null, options?: RequestOptions): RequestDetails;
  export function getVapidHeaders(
    audience: string,
    subject: string,
    publicKey: string,
    privateKey: string,
    contentEncoding: 'aes128gcm',
    expiration?: number,
  ): { Authorization: string };
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string };
}
