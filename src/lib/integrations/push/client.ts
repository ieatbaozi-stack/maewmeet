// ส่ง 1 ข้อความไปยัง push service — ADR 0018 §5 · RFC 8030 (TTL/Urgency/Topic) · RFC 8291 (เข้ารหัส) · RFC 8292 (VAPID)
//  - เข้ารหัส + JWT ด้วยไลบรารี web-push (ไม่เขียนคริปโตเอง) · ส่ง HTTP ด้วย fetch เอง: ไม่ตาม redirect · timeout PUSH_DISPATCH.timeoutMs
//  - VAPID JWT cache ต่อ aud (origin ของ push service) อายุ 12 ชม. ใช้ซ้ำจนเหลือ < 1 ชม. (Apple: exp ≤ 1 วัน · ไม่สร้างถี่กว่าชั่วโมงละครั้ง)
//  - ผลเป็นรหัสล้วน (ไม่มี endpoint/คีย์/JWT/เนื้อหา) · ห้าม log endpoint/p256dh/auth/JWT/private key (กฎ 7)
//  - ตัวเรียกเครือข่าย inject ได้ (เทสต์ห้ามยิง push service จริง)
import { generateRequestDetails, getVapidHeaders } from 'web-push';
import { PUSH_DISPATCH } from '@/lib/shared/limits';
import type { VapidConfig } from './config';
import { checkPushEndpoint } from './endpoint';

export type PushFetch = (url: string, init: RequestInit) => Promise<Response>;

let override: PushFetch | null = null;

export function setPushFetch(fn: PushFetch): void {
  override = fn;
}

export function resetPushFetch(): void {
  override = null;
}

function pushFetch(): PushFetch {
  return override ?? ((url, init) => fetch(url, init));
}

// ───────── VAPID JWT cache ─────────
type CachedJwt = { authorization: string; expSec: number; keyFingerprint: string };
const jwtCache = new Map<string, CachedJwt>();
let jwtMinted = 0;

/** จำนวน JWT ที่สร้างตั้งแต่เริ่ม process (เทสต์ตรวจการใช้ซ้ำ) */
export function vapidJwtMintCount(): number {
  return jwtMinted;
}

export function resetVapidJwtCache(): void {
  jwtCache.clear();
  jwtMinted = 0;
}

/** header Authorization (vapid t=…, k=…) ของ aud นี้ — ใช้ซ้ำจากแคชถ้ายังเหลืออายุ ≥ jwtRenewBeforeSec และคีย์เดิม */
export function vapidAuthorization(config: VapidConfig, aud: string, nowMs: number): string {
  const nowSec = Math.floor(nowMs / 1000);
  const hit = jwtCache.get(aud);
  if (hit && hit.keyFingerprint === config.keyFingerprint && hit.expSec - nowSec >= PUSH_DISPATCH.jwtRenewBeforeSec) return hit.authorization;
  const expSec = nowSec + PUSH_DISPATCH.jwtTtlSec;
  const { Authorization } = getVapidHeaders(aud, config.subject, config.publicKey, config.privateKey, 'aes128gcm', expSec);
  jwtCache.set(aud, { authorization: Authorization, expSec, keyFingerprint: config.keyFingerprint });
  jwtMinted += 1;
  return Authorization;
}

// ───────── ส่ง ─────────
export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushSendOptions = { ttlSec: number; urgency: 'normal' | 'high'; topic?: string };

export type PushResult =
  | { outcome: 'sent' }
  /** 404/410 — subscription ตาย ต้องลบ */
  | { outcome: 'gone'; code: string }
  /** 429 — retryAfterSec จาก Retry-After (ถ้ามี) */
  | { outcome: 'rate_limited'; code: string; retryAfterSec: number | null }
  /** 5xx / timeout / เครือข่าย / redirect */
  | { outcome: 'retry'; code: string }
  /** 413 และ 4xx อื่น */
  | { outcome: 'dead'; code: string };

/** reason ของ Apple/อื่น ๆ ใน body JSON {"reason":"BadJwtToken"} — รับเฉพาะคำล้วน (ไม่สะท้อนข้อความอิสระลงฐาน) */
async function reasonOf(res: Response): Promise<string | null> {
  try {
    const text = (await res.text()).slice(0, 1024);
    const reason = (JSON.parse(text) as { reason?: unknown }).reason;
    return typeof reason === 'string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(reason) ? reason : null;
  } catch {
    return null;
  }
}

/** Retry-After: วินาที หรือ HTTP-date → วินาทีจาก now (ไม่ติดลบ) · อ่านไม่ได้ = null */
export function parseRetryAfter(value: string | null, nowMs: number): number | null {
  if (value === null) return null;
  const v = value.trim();
  if (/^\d{1,9}$/.test(v)) return Number(v);
  const at = Date.parse(v);
  return Number.isFinite(at) ? Math.max(0, Math.ceil((at - nowMs) / 1000)) : null;
}

export async function sendPush(config: VapidConfig, target: PushTarget, payload: string, opts: PushSendOptions, nowMs: number): Promise<PushResult> {
  // S3: ตรวจ endpoint ซ้ำตอนส่งจริง (defense-in-depth เผื่อ allowlist เปลี่ยนหรือค่าในฐานผิดรูป — ไม่ยิงเครือข่ายเด็ดขาด)
  const checked = checkPushEndpoint(target.endpoint);
  if (!checked.ok) return { outcome: 'dead', code: 'PUSH_HOST' };
  let details: ReturnType<typeof generateRequestDetails>;
  try {
    const aud = checked.url.origin;
    details = generateRequestDetails({ endpoint: checked.url.href, keys: { p256dh: target.p256dh, auth: target.auth } }, payload, {
      vapidDetails: null,
      headers: { Authorization: vapidAuthorization(config, aud, nowMs) },
      TTL: opts.ttlSec,
      urgency: opts.urgency,
      ...(opts.topic ? { topic: opts.topic } : {}),
      contentEncoding: 'aes128gcm',
    });
  } catch {
    // คีย์/endpoint เสีย (ตรวจตอนรับแล้ว — มาถึงนี่ = ข้อมูลในฐานผิดรูป) · ไม่ log ข้อความ error (อาจมีค่า)
    return { outcome: 'dead', code: 'PUSH_ENCRYPT' };
  }
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(details.headers)) if (k.toLowerCase() !== 'content-length') headers[k] = String(v);

  let res: Response;
  try {
    res = await pushFetch()(details.endpoint, {
      method: 'POST',
      headers,
      body: details.body ? new Uint8Array(details.body) : null,
      redirect: 'manual',
      signal: AbortSignal.timeout(PUSH_DISPATCH.timeoutMs),
    });
  } catch (e) {
    return { outcome: 'retry', code: e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'PUSH_TIMEOUT' : 'PUSH_NETWORK' };
  }
  const status = res.status;
  if (status >= 200 && status < 300) {
    await res.body?.cancel().catch(() => undefined);
    return { outcome: 'sent' };
  }
  const code = `PUSH_HTTP_${status}`;
  if (status === 404 || status === 410) return { outcome: 'gone', code };
  if (status === 429) return { outcome: 'rate_limited', code, retryAfterSec: parseRetryAfter(res.headers.get('retry-after'), nowMs) };
  if (status >= 500) return { outcome: 'retry', code };
  // redirect ไม่ตาม (redirect: 'manual' → 3xx หรือ opaque status 0) — push service จริงไม่ redirect · ไม่ลองซ้ำ
  if (status === 0 || (status >= 300 && status < 400)) return { outcome: 'dead', code: 'PUSH_REDIRECT' };
  if (status === 413) return { outcome: 'dead', code };
  const reason = await reasonOf(res);
  return { outcome: 'dead', code: reason ? `${code}:${reason}` : code };
}
