// ตัวช่วย e2e ของ Web Push (ADR 0018) — Chromium ของ Playwright ไม่มี push service จริง (pushManager.subscribe ล้ม) จึงจำลองที่ระดับเบราว์เซอร์:
//   - `pushManager` ของ ServiceWorkerRegistration ถูกแทนด้วยตัวปลอมที่เก็บ subscription ใน localStorage (อยู่รอดหลังรีโหลดเหมือนของจริง)
//     endpoint ปลอมใช้โฮสต์ `web.push.apple.com` (ผ่าน allowlist ฝั่งเซิร์ฟเวอร์ → PUT/GET/DELETE ยิง API จริงทั้งหมด) คีย์ p256dh/auth สุ่มขนาดถูกต้อง
//   - service worker `/sw.js` ลงทะเบียนจริง · สิทธิ์ notifications ให้ผ่าน context.grantPermissions
//   - POST /api/me/push/test ถูก mock ใน spec (ไม่ให้เซิร์ฟเวอร์ยิงไป push service จริงด้วย endpoint ปลอม)
import { createECDH, randomBytes } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';

export type FakeOpts = {
  /** ลบ window.PushManager (เบราว์เซอร์ไม่รองรับ) */
  noPush?: boolean;
  /** เปิดจากไอคอนหน้าจอโฮม (display-mode: standalone) */
  standalone?: boolean;
  /** ทำให้ UA เป็น iPhone Safari (ใช้คู่กับ noPush = iPhone ที่ยังไม่ติดตั้ง) */
  iphone?: boolean;
  /**
   * ค่าเริ่มต้นของ Notification.permission (ดีฟอลต์ 'default') — Chromium แบบ headless รายงาน Notification.permission = 'denied' เสมอ
   * แม้ context.grantPermissions แล้ว (ตรวจแล้ว: permissions.query = 'granted' แต่ Notification.permission = 'denied') → จำลองทั้งค่าและ requestPermission()
   */
  permission?: 'granted' | 'denied' | 'default';
  /** requestPermission() คืน 'default' (กล่องหมดเวลา) */
  requestReturnsDefault?: boolean;
};

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

export async function installFakePush(context: BrowserContext, opts: FakeOpts = {}): Promise<void> {
  await context.addInitScript(
    ({ opts: o, ua }) => {
      const LS = '__fake_push_sub';
      const b64 = (u8: Uint8Array) => btoa(String.fromCharCode(...u8)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
      if (o.iphone) Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => ua });
      if (o.standalone) {
        const real = window.matchMedia.bind(window);
        window.matchMedia = (q: string) =>
          /display-mode:\s*standalone/.test(q)
            ? ({ matches: true, media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false } as unknown as MediaQueryList)
            : real(q);
      }
      let perm: NotificationPermission = o.permission ?? 'default';
      Object.defineProperty(Notification, 'permission', { configurable: true, get: () => perm });
      Notification.requestPermission = () => {
        if (o.requestReturnsDefault) return Promise.resolve('default' as NotificationPermission);
        if (perm !== 'denied') perm = 'granted';
        return Promise.resolve(perm);
      };
      if (o.noPush) {
        // @ts-expect-error — จำลองเบราว์เซอร์ที่ไม่มี PushManager
        delete window.PushManager;
        return;
      }
      type Rec = { endpoint: string; key: number[]; p256dh: string; auth: string };
      let rec: Rec | null = null;
      try {
        rec = JSON.parse(localStorage.getItem(LS) || 'null') as Rec | null;
      } catch {
        rec = null;
      }
      const make = (r: Rec) => ({
        endpoint: r.endpoint,
        expirationTime: null,
        options: { userVisibleOnly: true, applicationServerKey: new Uint8Array(r.key).buffer },
        toJSON: () => ({ endpoint: r.endpoint, expirationTime: null, keys: { p256dh: r.p256dh, auth: r.auth } }),
        unsubscribe: () => {
          localStorage.removeItem(LS);
          rec = null;
          return Promise.resolve(true);
        },
      });
      const fake = {
        getSubscription: () => Promise.resolve(rec ? make(rec) : null),
        permissionState: () => Promise.resolve('granted'),
        subscribe: (init: { applicationServerKey: ArrayBuffer | ArrayBufferView }) => {
          const k = init.applicationServerKey;
          const bytes = ArrayBuffer.isView(k) ? new Uint8Array(k.buffer, k.byteOffset, k.byteLength) : new Uint8Array(k);
          const p = new Uint8Array(65);
          p.set(rand(64), 1);
          p[0] = 4;
          rec = { endpoint: `https://web.push.apple.com/e2e-${b64(rand(12))}`, key: Array.from(bytes), p256dh: b64(p), auth: b64(rand(16)) };
          localStorage.setItem(LS, JSON.stringify(rec));
          return Promise.resolve(make(rec));
        },
      };
      Object.defineProperty(ServiceWorkerRegistration.prototype, 'pushManager', { configurable: true, get: () => fake });
    },
    { opts, ua: IPHONE_UA },
  );
}

/** subscription ถูกรูปสำหรับยิง PUT ตรงจากฝั่งเทสต์ (คีย์ P-256 จริง · endpoint ผ่าน allowlist) */
export function fakeSubscriptionBody(): { endpoint: string; keys: { p256dh: string; auth: string } } {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint: `https://web.push.apple.com/e2e-${randomBytes(12).toString('base64url')}`,
    keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
  };
}
