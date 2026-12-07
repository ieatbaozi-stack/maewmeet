// Service worker ของ Web Push (public/sw.js · ADR 0018 §2 · test requirement ข้อ 9) — รันไฟล์จริงใน sandbox (vm) พร้อม self จำลอง
//  - ไม่มี fetch listener/cache/importScripts · push แสดงเสมอแม้ payload เสีย · notificationclick รับเฉพาะ path ภายใน
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const SOURCE = readFileSync(path.resolve(import.meta.dirname, '../../public/sw.js'), 'utf8');
const ORIGIN = 'https://maewmeet.example';

type Handler = (event: Record<string, unknown>) => void;
type Shown = { title: string; options: Record<string, unknown> };

function boot(opts: { language?: string; clients?: Record<string, unknown>[]; showRejectsOnce?: boolean } = {}) {
  const handlers = new Map<string, Handler>();
  const shown: Shown[] = [];
  const opened: string[] = [];
  const calls: string[] = [];
  let rejected = false;
  const self = {
    location: { origin: ORIGIN },
    navigator: { language: opts.language ?? 'en-US' },
    addEventListener: (type: string, h: Handler) => handlers.set(type, h),
    skipWaiting: () => calls.push('skipWaiting'),
    clients: {
      claim: () => (calls.push('claim'), Promise.resolve()),
      matchAll: () => Promise.resolve(opts.clients ?? []),
      openWindow: (url: string) => (opened.push(url), Promise.resolve(null)),
    },
    registration: {
      showNotification: (title: string, options: Record<string, unknown>) => {
        if (opts.showRejectsOnce && !rejected) {
          rejected = true;
          return Promise.reject(new Error('bad option'));
        }
        shown.push({ title, options });
        return Promise.resolve();
      },
    },
  };
  const sandbox = { self, URL, Promise, String, JSON, Object, Array };
  vm.runInNewContext(SOURCE, sandbox, { filename: 'sw.js' });
  const waits: Promise<unknown>[] = [];
  const fire = async (type: string, event: Record<string, unknown>) => {
    const h = handlers.get(type);
    if (!h) throw new Error(`no ${type} handler`);
    h({ ...event, waitUntil: (p: Promise<unknown>) => waits.push(p) });
    await Promise.all(waits.splice(0));
  };
  return { handlers, shown, opened, calls, fire };
}

const pushEvent = (data: unknown) => ({ data: { json: () => (data instanceof Error ? (() => { throw data; })() : data) } });
const clickEvent = (data: unknown) => {
  const closed = { n: 0 };
  return { event: { notification: { data, close: () => (closed.n += 1) } }, closed };
};

describe('public/sw.js — โครงสร้าง', () => {
  it('ไม่มี fetch/cache/importScripts · มีแค่ install activate push notificationclick', () => {
    const { handlers } = boot();
    expect([...handlers.keys()].sort()).toEqual(['activate', 'install', 'notificationclick', 'push']);
    expect(handlers.has('fetch')).toBe(false);
    const code = SOURCE.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/\bcaches\b|importScripts|addEventListener\(\s*["']fetch["']/);
  });
  it('install = skipWaiting · activate = clients.claim', async () => {
    const { fire, calls } = boot();
    await fire('install', {});
    await fire('activate', {});
    expect(calls).toEqual(['skipWaiting', 'claim']);
  });
});

describe('push — แสดงเสมอ', () => {
  const payload = (over: Record<string, unknown> = {}) => ({
    web_push: 8030,
    notification: { title: 'นัดใหม่', body: 'ชวนไปกินข้าว', navigate: `${ORIGIN}/appointments/a1`, lang: 'th', dir: 'auto', tag: 'tg1', data: { url: '/appointments/a1' }, ...over },
  });

  it('payload ปกติ → title/body/tag/lang/url ตามที่ส่งมา', async () => {
    const { fire, shown } = boot();
    await fire('push', pushEvent(payload()));
    expect(shown).toHaveLength(1);
    expect(shown[0]!.title).toBe('นัดใหม่');
    expect(shown[0]!.options).toMatchObject({ body: 'ชวนไปกินข้าว', tag: 'tg1', lang: 'th', dir: 'auto', data: { url: '/appointments/a1' } });
  });

  it.each([
    ['ไม่มี data', { data: null }],
    ['JSON.parse พัง', pushEvent(new SyntaxError('bad'))],
    ['ไม่ใช่ออบเจ็กต์', pushEvent('hello')],
    ['ไม่มี notification', pushEvent({ web_push: 8030 })],
    ['title ไม่ใช่สตริง', pushEvent({ notification: { title: 42, body: 'x' } })],
    ['title ว่าง', pushEvent({ notification: { title: '', body: 'x' } })],
  ])('payload เสีย (%s) → ยังแสดงข้อความกลาง ไม่เงียบ', async (_n, event) => {
    const { fire, shown } = boot({ language: 'en-US' });
    await fire('push', event as Record<string, unknown>);
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({ title: 'maewmeet', options: { body: 'You have a new notification', lang: 'en', data: { url: '/notifications' } } });
  });

  it('ข้อความกลางตามภาษาของเครื่อง (th → ไทย)', async () => {
    const { fire, shown } = boot({ language: 'th-TH' });
    await fire('push', { data: null });
    expect(shown[0]).toMatchObject({ title: 'แมวเจอกัน', options: { body: 'มีการแจ้งเตือนใหม่', lang: 'th' } });
  });

  it('url ภายนอก/// ใน payload ถูกแทนด้วย /notifications ตั้งแต่ตอนแสดง', async () => {
    const { fire, shown } = boot();
    await fire('push', pushEvent(payload({ data: { url: 'https://evil.example/x' } })));
    await fire('push', pushEvent(payload({ data: { url: '//evil.example/x' } })));
    expect(shown.map((s) => (s.options.data as { url: string }).url)).toEqual(['/notifications', '/notifications']);
  });

  it('showNotification ล้มด้วยตัวเลือกแปลก → ลองซ้ำแบบเปล่า ยังแสดง', async () => {
    const { fire, shown } = boot({ showRejectsOnce: true });
    await fire('push', pushEvent(payload()));
    expect(shown).toHaveLength(1);
    expect(shown[0]!.title).toBe('นัดใหม่');
  });
});

describe('notificationclick — รับเฉพาะ path ภายใน', () => {
  it.each([
    ['https://evil.example/phish'],
    ['//evil.example/phish'],
    ['/\\evil.example'],
    ['javascript:alert(1)'],
    ['appointments/1'],
    ['/x\ny'],
    [42],
    [null],
    [undefined],
  ])('url %j → เปิด /notifications', async (url) => {
    const { fire, opened } = boot();
    const { event, closed } = clickEvent({ url });
    await fire('notificationclick', event);
    expect(closed.n).toBe(1);
    expect(opened).toEqual([`${ORIGIN}/notifications`]);
  });

  it('ไม่มี data เลย → /notifications', async () => {
    const { fire, opened } = boot();
    await fire('notificationclick', clickEvent(undefined).event);
    expect(opened).toEqual([`${ORIGIN}/notifications`]);
  });

  it('path ภายในไม่มีหน้าต่างเปิดอยู่ → openWindow(origin + path)', async () => {
    const { fire, opened } = boot();
    await fire('notificationclick', clickEvent({ url: '/appointments/a1?x=1#h' }).event);
    expect(opened).toEqual([`${ORIGIN}/appointments/a1?x=1#h`]);
  });

  it('มีหน้าต่างของแอปเปิดอยู่ → focus แล้ว navigate (ไม่เปิดหน้าต่างใหม่) · ไม่แตะหน้าต่าง origin อื่น', async () => {
    const log: string[] = [];
    const other = { url: 'https://other.example/', focus: () => (log.push('other-focus'), Promise.resolve()), navigate: () => (log.push('other-nav'), Promise.resolve()) };
    const mine = {
      url: `${ORIGIN}/me`,
      visibilityState: 'visible',
      focus() {
        log.push('focus');
        return Promise.resolve(mine);
      },
      navigate: (u: string) => (log.push(`nav ${u}`), Promise.resolve(mine)),
    };
    const { fire, opened } = boot({ clients: [other, mine] });
    await fire('notificationclick', clickEvent({ url: '/appointments/a1' }).event);
    expect(log).toEqual(['focus', `nav ${ORIGIN}/appointments/a1`]);
    expect(opened).toEqual([]);
  });

  it('navigate ล้ม → ถอยไป openWindow', async () => {
    const mine = { url: `${ORIGIN}/`, focus: () => Promise.resolve(mine), navigate: () => Promise.reject(new Error('x')) };
    const { fire, opened } = boot({ clients: [mine] });
    await fire('notificationclick', clickEvent({ url: '/groups' }).event);
    expect(opened).toEqual([`${ORIGIN}/groups`]);
  });
});
