// Web Push (ux) — ข้อความแจ้งเตือนบนเครื่อง: ครบทุก NOTIFICATION_KINDS ทั้ง TH/EN · ไม่ใช้ param ต้องห้าม · แบบซ่อน/กลางไม่มีตัวแปร
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser';
import { describe, expect, it } from 'vitest';
import { NOTIFICATION_KINDS } from '@/lib/data/notifications/notify';

const ROOT = path.resolve(import.meta.dirname, '../..');
const LOCALES = ['th', 'en'] as const;
type Tree = { [k: string]: string | Tree };

const load = (l: string) => JSON.parse(readFileSync(path.join(ROOT, 'messages', `${l}.json`), 'utf8')) as Tree;
const M = { th: load('th'), en: load('en') };

function get(tree: Tree, dotted: string): string | undefined {
  let cur: string | Tree | undefined = tree;
  for (const part of dotted.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = cur[part];
  }
  return typeof cur === 'string' ? cur : undefined;
}

function args(message: string): string[] {
  const names = new Set<string>();
  const walk = (els: MessageFormatElement[]) => {
    for (const el of els) {
      if (el.type === TYPE.literal || el.type === TYPE.pound) continue;
      names.add(el.value);
      if ('options' in el) for (const o of Object.values(el.options)) walk(o.value);
    }
  };
  walk(parse(message));
  return [...names];
}

// ตัวแปรที่ข้อความกระดิ่งใช้ได้อยู่แล้ว (ค่าดิบใน NotificationParamsByKind) — ห้ามมีสถานที่/รายละเอียด/PIN/โค้ด
const ALLOWED = new Set(['title', 'when', 'groupName', 'actorName', 'inviterName', 'inviteeName', 'memberName', 'responderName', 'changes', 'response', 'role', 'expiresAt']);

describe('push.<kind>.title|body', () => {
  for (const l of LOCALES) {
    it(`${l}: ครบทุก NOTIFICATION_KINDS`, () => {
      const missing = NOTIFICATION_KINDS.flatMap((k) => ['title', 'body'].map((f) => `push.${k}.${f}`)).filter((key) => !get(M[l], key)?.trim());
      expect(missing).toEqual([]);
    });

    it(`${l}: ใช้เฉพาะตัวแปรที่อนุญาต และ title/body ของ kind เดียวกันตรงกับอีกภาษา`, () => {
      const bad: string[] = [];
      for (const k of NOTIFICATION_KINDS) {
        for (const f of ['title', 'body']) {
          const key = `push.${k}.${f}`;
          const msg = get(M[l], key)!;
          const mine = args(msg).sort();
          for (const a of mine) if (!ALLOWED.has(a)) bad.push(`${l}:${key} ตัวแปรต้องห้าม ${a}`);
          const other = args(get(M[l === 'th' ? 'en' : 'th'], key)!).sort();
          if (mine.join() !== other.join()) bad.push(`${l}:${key} ตัวแปรไม่ตรงอีกภาษา`);
        }
      }
      expect(bad).toEqual([]);
    });

    it(`${l}: hidden/fallback/test ไม่มีตัวแปร (ไม่มีชื่อนัด/กลุ่ม/คน)`, () => {
      for (const n of ['hidden', 'fallback', 'test']) {
        for (const f of ['title', 'body']) {
          const msg = get(M[l], `push.${n}.${f}`);
          expect(msg, `${l}:push.${n}.${f}`).toBeTruthy();
          expect(args(msg!), `${l}:push.${n}.${f}`).toEqual([]);
        }
      }
    });
  }
});

describe('pushCard / pushPrompt / privacy.push', () => {
  const KEYS = [
    'pushCard.title', 'pushCard.lead', 'pushCard.enable', 'pushCard.disable', 'pushCard.test', 'pushCard.status.on', 'pushCard.status.off',
    'pushCard.status.blocked', 'pushCard.status.unsupported', 'pushCard.blocked.ios', 'pushCard.blocked.android', 'pushCard.install.step1',
    'pushCard.install.step4', 'pushCard.unsupported.title', 'pushCard.devices.thisDevice', 'pushCard.devices.remove', 'pushCard.preview.title',
    'pushCard.overlap', 'pushCard.error.generic', 'pushPrompt.text', 'pushPrompt.enable', 'pushPrompt.dismiss',
    'privacy.push.title', 'privacy.push.collect', 'privacy.push.service', 'privacy.push.lock', 'privacy.push.removal',
  ];
  it.each(LOCALES)('%s มีคีย์หลักครบ', (l) => {
    expect(KEYS.filter((k) => !get(M[l], k)?.trim())).toEqual([]);
  });
});
