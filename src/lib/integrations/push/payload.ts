// ข้อความ Web Push — ADR 0018 §5/§6 · แปลตาม user.locale ณ เวลาส่ง ด้วยคีย์ push.<kind>.title|body (ux · messages/*.json)
//  - ค่า ICU + ปลายทางมาจาก notificationView ตัวเดียวกับกระดิ่ง (ชื่อตัวแปรตรงกับ notifications.<kind>) → URL = หน้าเดียวกับที่กระดิ่งลิงก์ (path ภายในเท่านั้น)
//  - preview 'hidden' (D2) → push.hidden.* ทุกชนิด ไม่มีชื่อนัด/กลุ่ม/คน · ชนิดไม่รู้จัก/params ไม่ครบ/ไม่มีคีย์ → push.fallback.* + /notifications
//  - รูป Declarative Web Push (web_push: 8030 — iOS/iPadOS 18.4+ แสดงเองได้) + notification.data.url (path ภายใน) ให้ public/sw.js ใช้
//  - ≤ PUSH_DISPATCH.maxPayloadBytes (3993) ไบต์ — ตัดข้อความยาว · ยังเกิน → ข้อความกลาง
//  - Topic/tag = HMAC ที่ไม่มีความหมาย (ไม่มี id ดิบ) · ไม่มีสถานที่/รายละเอียด/PIN/token/โค้ด
import { createHmac, hkdfSync } from 'node:crypto';
import { createTranslator } from 'next-intl';
import { notificationView } from '@/components/notifications/model';
import type { NotificationKind } from '@/lib/data/notifications/notify';
import { PUSH_DISPATCH } from '@/lib/shared/limits';
import en from '../../../../messages/en.json';
import th from '../../../../messages/th.json';

export type PushLocale = 'th' | 'en';
export type PushPreview = 'full' | 'hidden';

type Translator = ((key: string, values?: Record<string, string>) => string) & { has: (key: string) => boolean };

const translators = new Map<PushLocale, Translator>();
function translator(locale: PushLocale): Translator {
  let t = translators.get(locale);
  if (!t) {
    t = createTranslator({ locale, messages: (locale === 'th' ? th : en) as never, onError: () => undefined }) as unknown as Translator;
    translators.set(locale, t);
  }
  return t;
}

export type PushMessage = {
  /** JSON ที่ส่ง (ก่อนเข้ารหัส) */
  json: string;
  title: string;
  body: string;
  /** path ภายใน (ขึ้นต้น '/' ไม่ใช่ '//') */
  url: string;
};

/** path ภายในเท่านั้น — อย่างอื่น → /notifications (กติกาเดียวกับ sw.js) */
export function safeInternalPath(href: string | null): string {
  if (href === null || !href.startsWith('/') || href.startsWith('//') || href.includes('\\')) return '/notifications';
  return href;
}

const ISOLATES = /[⁦-⁩‪-‮]/g;
const VALUE_MAX = 120;
const cut = (s: string, max: number): string => {
  const cps = [...s];
  return cps.length <= max ? s : `${cps.slice(0, max - 1).join('')}…`;
};
const cleanValue = (v: string, max: number) => cut(v.replace(ISOLATES, ''), max);

function build(input: { title: string; body: string; url: string; locale: PushLocale; tag: string; appOrigin: string | null }): PushMessage {
  const navigate = input.appOrigin ? `${input.appOrigin}${input.url}` : input.url;
  const json = JSON.stringify({
    web_push: 8030,
    notification: { title: input.title, body: input.body, navigate, lang: input.locale, dir: 'auto', tag: input.tag, data: { url: input.url } },
  });
  return { json, title: input.title, body: input.body, url: input.url };
}

const bytes = (s: string) => Buffer.byteLength(s, 'utf8');

/** ข้อความของแถวกระดิ่ง · notificationId ใช้ทำ tag เมื่อชนิดนั้นไม่แทนที่กัน */
export function renderPushMessage(input: {
  kind: string;
  params: Record<string, unknown>;
  locale: PushLocale;
  preview: PushPreview;
  tag: string;
  appOrigin: string | null;
}): PushMessage {
  const t = translator(input.locale);
  const fallback = () => build({ title: t('push.fallback.title'), body: t('push.fallback.body'), url: '/notifications', locale: input.locale, tag: input.tag, appOrigin: input.appOrigin });
  const view = notificationView(input.kind, input.params, input.locale, t('account.deletedName'), t('common.systemAdmin'));
  if (!view.known) return fallback();
  const url = safeInternalPath(view.href);
  if (input.preview === 'hidden') {
    return build({ title: t('push.hidden.title'), body: t('push.hidden.body'), url, locale: input.locale, tag: input.tag, appOrigin: input.appOrigin });
  }
  const base = `push.${input.kind}`;
  if (!t.has(`${base}.title`) || !t.has(`${base}.body`)) return fallback();
  for (const max of [VALUE_MAX, 40, 16]) {
    const values = Object.fromEntries(Object.entries(view.values).map(([k, v]) => [k, cleanValue(v, max)]));
    const msg = build({ title: t(`${base}.title`, values), body: t(`${base}.body`, values), url, locale: input.locale, tag: input.tag, appOrigin: input.appOrigin });
    if (bytes(msg.json) <= PUSH_DISPATCH.maxPayloadBytes) return msg;
  }
  return fallback();
}

/** ข้อความทดสอบ (POST /api/me/push/test) — ไม่มีข้อมูลผู้ใช้ · เปิด /me */
export function renderTestPushMessage(locale: PushLocale, tag: string, appOrigin: string | null): PushMessage {
  const t = translator(locale);
  return build({ title: t('push.test.title'), body: t('push.test.body'), url: '/me', locale, tag, appOrigin });
}

// ───────── header ─────────
/** ชนิดที่ "แทนที่" รายการยังไม่อ่านในกระดิ่ง (notify.ts replaceUnread) → Topic เดียวกันให้ push service แทนข้อความค้างได้ */
const REPLACING_KINDS: ReadonlySet<string> = new Set(['appointment.updated', 'appointment.guest.updated', 'appointment.rsvp_changed']);

const topicKeys = new Map<string, Buffer>();
function topicKey(appSecretB64: string): Buffer {
  let k = topicKeys.get(appSecretB64);
  if (!k) {
    k = Buffer.from(hkdfSync('sha256', Buffer.from(appSecretB64, 'base64'), Buffer.alloc(0), 'maewmeet/push-topic/v1', 32));
    topicKeys.set(appSecretB64, k);
  }
  return k;
}

/** Topic (RFC 8030 §5.4): ≤ 32 ตัว base64url · HMAC ไม่มีความหมาย · null = ชนิดที่ไม่แทนที่กัน */
export function pushTopic(kind: string, params: Record<string, unknown>, appSecretB64: string): string | null {
  if (!REPLACING_KINDS.has(kind) || typeof params.appointmentId !== 'string') return null;
  const who = kind === 'appointment.rsvp_changed' && typeof params.responderId === 'string' ? params.responderId : '';
  return createHmac('sha256', topicKey(appSecretB64)).update(`${kind}|${params.appointmentId}|${who}`, 'utf8').digest('base64url').slice(0, 32);
}

const SEC = 1000;

/**
 * TTL (วินาที) ตาม ADR 0018 §5: เตือน 1 ชม. = ถึงเวลาเริ่มนัด (≤ 3600) · เตือน 1 วัน = ถึงเวลาเริ่มนัด · ถามยืนยัน = ถึงเวลาเริ่ม (≤ 1 วัน) · อื่น 86400
 * ≤ 0 = เลยเวลาเริ่มแล้ว → ไม่ส่ง (ผู้เรียกตัดเป็น dead)
 */
export function pushTtlSec(kind: string, params: Record<string, unknown>, now: number): number {
  const startAt = typeof params.startAt === 'number' && Number.isFinite(params.startAt) ? params.startAt : null;
  const untilStart = startAt === null ? null : Math.floor((startAt - now) / SEC);
  if (kind === 'appointment.reminder_1h') return untilStart === null ? 0 : Math.min(untilStart, PUSH_DISPATCH.reminder1hMaxTtlSec);
  if (kind === 'appointment.reminder_1d') return untilStart ?? 0;
  if (kind === 'appointment.rsvp_nudge') return untilStart === null ? 0 : Math.min(untilStart, PUSH_DISPATCH.defaultTtlSec);
  return PUSH_DISPATCH.defaultTtlSec;
}

export function pushUrgency(kind: string): 'high' | 'normal' {
  return kind === 'appointment.reminder_1d' || kind === 'appointment.reminder_1h' ? 'high' : 'normal';
}

/** เทสต์วนจาก union: ทุกชนิดต้องมีคีย์ข้อความ (ชนิดใหม่ใน NOTIFICATION_KINDS ต้องเพิ่มคีย์ push.<kind>.*) */
export function pushMessageKeys(kind: NotificationKind): readonly [string, string] {
  return [`push.${kind}.title`, `push.${kind}.body`];
}
