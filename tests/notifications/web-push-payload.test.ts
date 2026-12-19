// ADR 0018 Test requirements ข้อ 1 (Payload) — unit ล้วน ไม่แตะฐาน
// ทุกชนิดใน NOTIFICATION_KINDS มีคีย์ push.<kind>.title|body ทั้ง TH/EN (วนจาก union) · ≤ 3993 ไบต์แม้ชื่อยาวสุด · hidden ไม่มีชื่อ · ไม่มีคีย์ต้องห้าม · URL = path ภายใน
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import th from '../../messages/th.json';
import { NOTIFICATION_KINDS, type NotificationKind } from '@/lib/data/notifications/notify';
import { pushMessageKeys, pushTopic, pushTtlSec, pushUrgency, renderPushMessage, renderTestPushMessage, safeInternalPath } from '@/lib/integrations/push/payload';
import { PUSH_DISPATCH } from '@/lib/shared/limits';

const NOW = Date.UTC(2026, 11, 8, 3);
const START = NOW + 26 * 3_600_000;
const SECRET = Buffer.alloc(32, 7).toString('base64');
const ORIGIN = 'https://maewmeet.test';

const LONG_TITLE = 'ก'.repeat(80) + '😀'.repeat(10);
const LONG_NAME = 'ข'.repeat(40);
const GROUP = 'ค'.repeat(40);

/** params ตัวอย่างต่อชนิด — ชื่อยาวสุดตามเพดานของระบบ (+ เกิน) */
function sampleParams(kind: NotificationKind, name = LONG_NAME, title = LONG_TITLE, group = GROUP): Record<string, unknown> {
  const appt = { groupId: 'g-1', groupName: group, appointmentId: 'a-1', title, startAt: START, tz: 'Asia/Bangkok' };
  switch (kind) {
    case 'group.invite.received':
      return { groupId: 'g-1', groupName: group, inviterName: name, inviteId: 'i-1', actorSystemAdmin: false };
    case 'group.invite.accepted':
    case 'group.invite.declined':
      return { groupId: 'g-1', groupName: group, inviteeName: name, inviteId: 'i-1' };
    case 'appointment.created':
    case 'appointment.reminder_1d':
    case 'appointment.reminder_1h':
    case 'appointment.rsvp_nudge':
    case 'appointment.guest.cancelled':
      return appt;
    case 'appointment.cancelled':
      return { ...appt, actorName: name, actorId: 'u-x', actorSystemAdmin: false };
    case 'appointment.updated':
      return { ...appt, actorName: name, actorId: 'u-x', actorSystemAdmin: false, changes: 'both' };
    case 'appointment.guest.updated':
      return { ...appt, changes: 'time' };
    case 'appointment.rsvp_changed':
      return { ...appt, responderName: name, responderId: 'u-r', response: 'maybe' };
    case 'appointment.guest.removed':
      return { groupId: 'g-1', groupName: group, title, startAt: START, tz: 'Asia/Bangkok' };
    case 'group.member.joined':
    case 'group.member.left':
      return { groupId: 'g-1', groupName: group, memberName: name, memberId: 'u-m' };
    case 'group.member.removed':
      return { groupId: 'g-1', groupName: group };
    case 'group.member.role_changed':
      return { groupId: 'g-1', groupName: group, role: 'moderator' };
    case 'group.restored':
      return { groupId: 'g-1', groupName: group, actorSystemAdmin: true };
    case 'pin_reset.approved':
      return { expiresAt: START };
    case 'pin_reset.cancelled_by_login':
      return {};
  }
}

const lookup = (messages: unknown, key: string): unknown => key.split('.').reduce<unknown>((o, seg) => (o as Record<string, unknown> | undefined)?.[seg], messages);
const render = (kind: NotificationKind, locale: 'th' | 'en', preview: 'full' | 'hidden', params = sampleParams(kind)) =>
  renderPushMessage({ kind, params, locale, preview, tag: 't', appOrigin: ORIGIN });

describe('ข้อความ push ทุกชนิด (วนจาก NOTIFICATION_KINDS)', () => {
  it('ทุกชนิดมี push.<kind>.title|body ทั้ง th/en + push.hidden/fallback/test', () => {
    for (const kind of NOTIFICATION_KINDS) {
      for (const key of pushMessageKeys(kind)) {
        expect(typeof lookup(th, key), `th ${key}`).toBe('string');
        expect(typeof lookup(en, key), `en ${key}`).toBe('string');
      }
    }
    for (const key of ['push.hidden.title', 'push.hidden.body', 'push.fallback.title', 'push.fallback.body', 'push.test.title', 'push.test.body']) {
      expect(typeof lookup(th, key), key).toBe('string');
      expect(typeof lookup(en, key), key).toBe('string');
    }
  });

  it('ทุกชนิด × th/en × full/hidden: แปลได้จริง (ไม่ตก fallback) · ≤ 3993 ไบต์ · URL เป็น path ภายใน · รูป Declarative Web Push', () => {
    for (const kind of NOTIFICATION_KINDS) {
      for (const locale of ['th', 'en'] as const) {
        for (const preview of ['full', 'hidden'] as const) {
          const m = render(kind, locale, preview);
          expect(Buffer.byteLength(m.json, 'utf8'), `${kind} ${locale} ${preview}`).toBeLessThanOrEqual(PUSH_DISPATCH.maxPayloadBytes);
          expect(m.url.startsWith('/') && !m.url.startsWith('//'), m.url).toBe(true);
          const parsed = JSON.parse(m.json) as { web_push: number; notification: { title: string; body: string; navigate: string; lang: string; data: { url: string } } };
          expect(parsed.web_push).toBe(8030);
          expect(parsed.notification.data.url).toBe(m.url);
          expect(new URL(parsed.notification.navigate).origin).toBe(ORIGIN);
          expect(new URL(parsed.notification.navigate).pathname + new URL(parsed.notification.navigate).search).toBe(m.url);
          expect(parsed.notification.lang).toBe(locale);
          if (preview === 'full') {
            // หัวข้อของชนิดนั้นจริง (ไม่ตก fallback) — หัวข้อใน messages ไม่มีตัวแปร
            expect(m.title, `${kind} ${locale}`).toBe(lookup(locale === 'th' ? th : en, `push.${kind}.title`));
            expect(m.body).not.toBe(lookup(locale === 'th' ? th : en, 'push.fallback.body'));
            expect(m.body).not.toMatch(/\{[a-zA-Z]+\}/); // ไม่มีตัวแปร ICU ค้าง
          }
        }
      }
    }
  });

  it('URL ตรงกับกระดิ่ง: นัด → /appointments/<id> · คำเชิญ → /groups · PIN → /me · ถูกนำออกจากนัด → /', () => {
    expect(render('appointment.created', 'th', 'full').url).toBe('/appointments/a-1');
    expect(render('appointment.reminder_1h', 'en', 'hidden').url).toBe('/appointments/a-1');
    expect(render('group.invite.received', 'th', 'full').url).toBe('/groups');
    expect(render('group.member.joined', 'th', 'full').url).toBe('/groups/g-1');
    expect(render('pin_reset.approved', 'th', 'full').url).toBe('/me');
    expect(render('appointment.guest.removed', 'th', 'full').url).toBe('/');
  });

  it('ชื่อยาวเกินเพดาน (สมมุติข้อมูลเสีย 3000 ตัวอักษร) ยังไม่เกิน 3993 ไบต์ (ตัดข้อความ)', () => {
    const huge = 'ฮ'.repeat(3000);
    for (const kind of NOTIFICATION_KINDS) {
      const m = render(kind, 'th', 'full', sampleParams(kind, huge, huge, huge));
      expect(Buffer.byteLength(m.json, 'utf8'), kind).toBeLessThanOrEqual(PUSH_DISPATCH.maxPayloadBytes);
    }
  });

  it('hidden: ไม่มีชื่อนัด/กลุ่ม/คนใน payload ทุกชนิด · เป็นข้อความกลางเดียวกัน', () => {
    const marks = { name: 'คนชื่อลับ', title: 'นัดชื่อลับ', group: 'กลุ่มชื่อลับ' };
    for (const kind of NOTIFICATION_KINDS) {
      for (const locale of ['th', 'en'] as const) {
        const m = renderPushMessage({ kind, params: sampleParams(kind, marks.name, marks.title, marks.group), locale, preview: 'hidden', tag: 't', appOrigin: ORIGIN });
        for (const v of Object.values(marks)) expect(m.json, `${kind} ${locale}`).not.toContain(v);
        expect(m.title).toBe(lookup(locale === 'th' ? th : en, 'push.hidden.title'));
        expect(m.body).toBe(lookup(locale === 'th' ? th : en, 'push.hidden.body'));
      }
    }
  });

  it('ไม่มีคีย์/ค่าต้องห้ามใน payload (สถานที่ รายละเอียด PIN token โค้ด id ภายใน)', () => {
    for (const kind of NOTIFICATION_KINDS) {
      const params = { ...sampleParams(kind), placeName: 'ที่ลับ', description: 'รายละเอียดลับ' };
      const m = render(kind, 'th', 'full', params);
      const keys = JSON.stringify(Object.keys(JSON.parse(m.json) as object)) + JSON.stringify(Object.keys((JSON.parse(m.json) as { notification: object }).notification));
      expect(keys).not.toMatch(/pin|token|hash|secret|code|password/i);
      expect(m.json).not.toMatch(/ที่ลับ|รายละเอียดลับ|u-x|u-r|u-m|i-1/);
    }
  });

  it('ชนิดไม่รู้จัก / params ไม่ครบ → ข้อความกลาง + /notifications', () => {
    const t = (th as { push: { fallback: { title: string; body: string } } }).push.fallback;
    const a = renderPushMessage({ kind: 'x.unknown', params: {}, locale: 'th', preview: 'full', tag: 't', appOrigin: ORIGIN });
    const b = renderPushMessage({ kind: 'appointment.created', params: { title: 'x' }, locale: 'th', preview: 'full', tag: 't', appOrigin: ORIGIN });
    for (const m of [a, b]) expect(m).toMatchObject({ title: t.title, body: t.body, url: '/notifications' });
  });

  it('safeInternalPath: ภายนอก / // / backslash → /notifications', () => {
    expect(safeInternalPath('https://evil.example/x')).toBe('/notifications');
    expect(safeInternalPath('//evil.example/x')).toBe('/notifications');
    expect(safeInternalPath('/\\evil.example')).toBe('/notifications');
    expect(safeInternalPath(null)).toBe('/notifications');
    expect(safeInternalPath('/appointments/a')).toBe('/appointments/a');
  });

  it('ข้อความทดสอบ: ไม่มีข้อมูลผู้ใช้ · เปิด /me', () => {
    const m = renderTestPushMessage('en', 'test-1', ORIGIN);
    expect(m.url).toBe('/me');
    expect(m.body).toBe((en as { push: { test: { body: string } } }).push.test.body);
  });
});

describe('header: TTL / Urgency / Topic (ADR 0018 §5)', () => {
  it('TTL: เตือน 1 ชม. ≤ 3600 และถึงเวลาเริ่ม · เตือน 1 วัน = ถึงเวลาเริ่ม · อื่น 86400 · เลยเวลาเริ่ม ≤ 0', () => {
    const p = (startAt: number) => ({ startAt });
    expect(pushTtlSec('appointment.reminder_1h', p(NOW + 50 * 60_000), NOW)).toBe(3000);
    expect(pushTtlSec('appointment.reminder_1h', p(NOW + 5 * 3_600_000), NOW)).toBe(3600);
    expect(pushTtlSec('appointment.reminder_1d', p(NOW + 25 * 3_600_000), NOW)).toBe(25 * 3600);
    expect(pushTtlSec('appointment.created', p(NOW + 99 * 3_600_000), NOW)).toBe(86_400);
    expect(pushTtlSec('appointment.reminder_1d', p(NOW - 1000), NOW)).toBeLessThanOrEqual(0);
  });

  it('Urgency: เตือนนัด high · อื่น normal', () => {
    expect(pushUrgency('appointment.reminder_1h')).toBe('high');
    expect(pushUrgency('appointment.reminder_1d')).toBe('high');
    expect(pushUrgency('appointment.created')).toBe('normal');
  });

  it('Topic: เฉพาะชนิดที่แทนที่กัน · ≤ 32 ตัว base64url · ไม่มี id ดิบ · นัด/ผู้ตอบต่างกัน = topic ต่างกัน', () => {
    const t1 = pushTopic('appointment.updated', { appointmentId: 'a-1' }, SECRET)!;
    expect(t1).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
    expect(t1).not.toContain('a-1');
    expect(pushTopic('appointment.updated', { appointmentId: 'a-1' }, SECRET)).toBe(t1);
    expect(pushTopic('appointment.updated', { appointmentId: 'a-2' }, SECRET)).not.toBe(t1);
    const r1 = pushTopic('appointment.rsvp_changed', { appointmentId: 'a-1', responderId: 'u1' }, SECRET);
    expect(r1).not.toBe(pushTopic('appointment.rsvp_changed', { appointmentId: 'a-1', responderId: 'u2' }, SECRET));
    expect(pushTopic('appointment.created', { appointmentId: 'a-1' }, SECRET)).toBeNull();
  });
});
