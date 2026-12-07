// ตรวจ subscription ที่ client ส่งมา — ADR 0018 §7 (กัน SSRF: เซิร์ฟเวอร์จะ POST ไปที่ endpoint นี้) · ห้าม log ค่า endpoint/คีย์ (กฎ 7)
//  - https: เท่านั้น · ไม่มี userinfo · พอร์ตปริยาย (ไม่ระบุพอร์ต) · ไม่มี fragment · ยาว ≤ 1024 · โฮสต์ตรง allowlist ด้านล่าง (ตรงตัว หรือ subdomain ขอบ label)
//  - IP ตรง / localhost / โฮสต์อื่นทั้งหมด → ไม่ผ่าน (allowlist เป็นชื่อโดเมนล้วน)
//  - p256dh = 65 ไบต์ขึ้นต้น 0x04 (P-256 uncompressed) · auth = 16 ไบต์ (RFC 8291 §3)

/**
 * allowlist โฮสต์ของ push service (เข้าถึง 2026-12-08) — **ต้องยืนยันกับ endpoint จริงบน preview ก่อน merge** (D7 · ADR 0018 "ยังไม่ยืนยัน")
 *  - Apple (Safari/iOS/iPadOS 16.4+): `*.push.apple.com` — Apple Developer "Sending web push notifications in web apps and browsers"
 *    https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers ("allow URLs from *.push.apple.com")
 *  - Chrome/Android Chrome (FCM): `fcm.googleapis.com` — endpoint รูป https://fcm.googleapis.com/fcm/send/… หรือ /wp/…
 *    https://web.dev/articles/push-notifications-web-push-protocol · https://firebase.google.com/docs/cloud-messaging/js/client
 *  - Firefox (Mozilla autopush): `updates.push.services.mozilla.com`
 *    https://mozilla-services.readthedocs.io/en/latest/services/push.html (autopush endpoint)
 *  - Edge (Windows Push Notification Services): `*.notify.windows.com` (เช่น wns2-*.notify.windows.com)
 *    https://learn.microsoft.com/en-us/windows/apps/design/shell/tiles-and-notifications/windows-push-notification-services--wns--overview
 * เพิ่มโฮสต์ = แก้ที่นี่ที่เดียว + security ตรวจ
 */
export const PUSH_HOST_ALLOWLIST: readonly { readonly host: string; readonly subdomains: boolean }[] = [
  { host: 'push.apple.com', subdomains: true },
  { host: 'fcm.googleapis.com', subdomains: false },
  { host: 'updates.push.services.mozilla.com', subdomains: false },
  { host: 'notify.windows.com', subdomains: true },
];

export const PUSH_ENDPOINT_MAX = 1024;

export type EndpointCheck = { ok: true; url: URL } | { ok: false; reason: 'TOO_LONG' | 'INVALID' | 'NOT_ALLOWED' };

export function isAllowedPushHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return PUSH_HOST_ALLOWLIST.some((a) => h === a.host || (a.subdomains && h.endsWith(`.${a.host}`) && h.length > a.host.length + 1));
}

export function checkPushEndpoint(raw: string): EndpointCheck {
  if (raw.length > PUSH_ENDPOINT_MAX) return { ok: false, reason: 'TOO_LONG' };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'INVALID' };
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '' || url.hash !== '') return { ok: false, reason: 'INVALID' };
  // ไม่ยอมให้ URL ที่ parse แล้วต่างจากที่ส่งมา (เช่น ช่องว่าง/ตัวพิมพ์ใหญ่ในโฮสต์/backslash) — เก็บและส่งตามค่าที่ตรวจแล้วเท่านั้น
  if (url.href !== raw) return { ok: false, reason: 'INVALID' };
  if (!isAllowedPushHost(url.hostname)) return { ok: false, reason: 'NOT_ALLOWED' };
  return { ok: true, url };
}

const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function decode(v: string): Buffer | null {
  if (!B64URL.test(v)) return null;
  return Buffer.from(v.replace(/=+$/, ''), 'base64url');
}

/** คีย์ถูกขนาดไหม · คืนค่าแบบ base64url ไม่มี '=' (รูปเดียวที่เก็บ) */
export function normalizePushKeys(keys: { p256dh: string; auth: string }): { p256dh: string; auth: string } | null {
  const p = decode(keys.p256dh);
  const a = decode(keys.auth);
  if (!p || p.length !== 65 || p[0] !== 0x04) return null;
  if (!a || a.length !== 16) return null;
  return { p256dh: p.toString('base64url'), auth: a.toString('base64url') };
}
