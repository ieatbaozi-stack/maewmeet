// การ์ด/แถบชวน Web Push ฝั่งเซิร์ฟเวอร์ (SSR) — ไม่มี env = ไม่เรนเดอร์อะไรเลย · มี env = เรนเดอร์สถานะ "กำลังตรวจ" (ยังไม่เดาสถานะเบราว์เซอร์ตอน hydrate)
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it } from 'vitest';
import { PushPrompt } from '@/components/push/PushPrompt';
import { PushProvider } from '@/components/push/PushProvider';
import { PushSection } from '@/components/push/PushSection';
import en from '../../messages/en.json';
import th from '../../messages/th.json';

// ส่ง children เป็นอาร์กิวเมนต์ที่สาม (กฎ react/no-children-prop) — ผ่อนชนิด props เฉพาะในไฟล์เทสต์นี้
type Loose = ComponentType<Record<string, unknown>>;

const KEY = 'BB7H24jIY0K-upXcvmr9JbpPbJlqAuUmzv0Us6VDKffjAozvvbmYRxjyi1GzYEeY2L99Xf6_RmDBHyKEfl2rW7o'; // คีย์ทดสอบ (ไม่ใช่ของจริง)

function render(locale: 'en' | 'th', vapid: string | null | 'no-provider'): string {
  const inner = createElement('div', null, createElement(PushSection), createElement(PushPrompt));
  const tree = vapid === 'no-provider' ? inner : createElement(PushProvider as Loose, { vapidPublicKey: vapid }, inner);
  return renderToStaticMarkup(createElement(NextIntlClientProvider as Loose, { locale, messages: locale === 'en' ? en : th, timeZone: 'Asia/Bangkok' }, tree));
}

describe('การ์ด/แถบชวน SSR', () => {
  it('ไม่มี env (key = null) → ไม่แสดงการ์ดและแถบชวนเลย', () => {
    expect(render('en', null)).toBe('<div></div>');
  });
  it('ไม่มี provider → ถือว่าปิด', () => {
    expect(render('th', 'no-provider')).toBe('<div></div>');
  });
  it.each(['en', 'th'] as const)('มี env (%s) → การ์ดสถานะ checking + หัวข้อ/คำอธิบายจาก messages · ยังไม่มีปุ่ม · แถบชวนยังไม่ขึ้น', (locale) => {
    const html = render(locale, KEY);
    const m = locale === 'en' ? en : th;
    expect(html).toContain('data-state="checking"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain(m.pushCard.title);
    expect(html).toContain(m.pushCard.lead.replace(/’/g, '&#x27;').slice(0, 20));
    expect(html).not.toContain('<button');
    expect(html).not.toContain('push-prompt');
  });
});
