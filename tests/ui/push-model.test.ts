// ตรรกะล้วนของ Web Push ฝั่งหน้าจอ (components/push/push-model.ts · WEB_PUSH_UI)
import { describe, expect, it } from 'vitest';
import { detectSupport, isIosDevice, parsePushServer, PUSH_PROMPT_KEY, sameKey, shouldShowPrompt, showDevicesTitle, sortDevices, urlBase64ToBytes, viewFor, type PromptEnv, type SupportEnv } from '@/components/push/push-model';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const MAC_TOUCH = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const env = (o: Partial<SupportEnv> = {}): SupportEnv => ({ hasServiceWorker: true, hasPushManager: true, hasNotification: true, userAgent: ANDROID, maxTouchPoints: 5, ...o });

describe('detectSupport', () => {
  it('มีครบ = ok (ไม่ว่าจะติดตั้งหรือไม่)', () => {
    expect(detectSupport(env(), false)).toBe('ok');
    expect(detectSupport(env({ userAgent: IPHONE }), true)).toBe('ok');
  });
  it('iPhone/iPad ที่ยังไม่ติดตั้ง (ไม่มี PushManager) = ขั้นตอนติดตั้ง', () => {
    expect(detectSupport(env({ userAgent: IPHONE, hasPushManager: false }), false)).toBe('ios-install');
    expect(detectSupport(env({ userAgent: MAC_TOUCH, hasPushManager: false }), false)).toBe('ios-install');
  });
  it('ไม่มี PushManager บนเครื่องอื่น = ไม่รองรับ · iOS ที่ติดตั้งแล้วแต่ยังไม่มี = ไม่รองรับ (ไม่ชี้ติดตั้งซ้ำ)', () => {
    expect(detectSupport(env({ hasPushManager: false }), false)).toBe('unsupported');
    expect(detectSupport(env({ hasServiceWorker: false }), false)).toBe('unsupported');
    expect(detectSupport(env({ hasNotification: false }), false)).toBe('unsupported');
    expect(detectSupport(env({ userAgent: MAC_TOUCH, hasPushManager: false, maxTouchPoints: 0 }), false)).toBe('unsupported');
    expect(detectSupport(env({ userAgent: IPHONE, hasPushManager: false }), true)).toBe('unsupported');
  });
  it('isIosDevice: Mac จริง (ไม่มีจอสัมผัส) ไม่ใช่', () => {
    expect(isIosDevice(MAC_TOUCH, 0)).toBe(false);
    expect(isIosDevice(MAC_TOUCH, 5)).toBe(true);
  });
});

describe('viewFor', () => {
  it('denied = blocked · granted + มี subscription = on · อื่น ๆ = off (default ไม่ใช่ error)', () => {
    expect(viewFor('denied', true)).toBe('blocked');
    expect(viewFor('denied', false)).toBe('blocked');
    expect(viewFor('granted', true)).toBe('on');
    expect(viewFor('granted', false)).toBe('off');
    expect(viewFor('default', false)).toBe('off');
    expect(viewFor('default', true)).toBe('off');
  });
});

describe('คีย์ VAPID', () => {
  it('urlBase64ToBytes: base64url ไม่มี padding ↔ ไบต์ · ผิดรูป = null', () => {
    expect([...urlBase64ToBytes('AQID')!]).toEqual([1, 2, 3]);
    expect([...urlBase64ToBytes('-_8')!]).toEqual([251, 255]);
    expect(urlBase64ToBytes('a+b/')).toBeNull();
    expect(urlBase64ToBytes('')).toBeNull();
    expect(urlBase64ToBytes('a')).toBeNull();
  });
  it('sameKey: เทียบไบต์ · ไม่รู้คีย์ = ไม่ตรง (ให้สมัครใหม่)', () => {
    const k = new Uint8Array([4, 1, 2, 3]);
    expect(sameKey(k.buffer.slice(0) as ArrayBuffer, k)).toBe(true);
    expect(sameKey(new Uint8Array([4, 1, 2, 9]).buffer, k)).toBe(false);
    expect(sameKey(new Uint8Array([4, 1, 2]).buffer, k)).toBe(false);
    expect(sameKey(null, k)).toBe(false);
    expect(sameKey(undefined, k)).toBe(false);
    // view ที่มี byteOffset
    const big = new Uint8Array([0, 4, 1, 2, 3]);
    expect(sameKey(new Uint8Array(big.buffer, 1, 4), k)).toBe(true);
  });
});

describe('parsePushServer / sortDevices', () => {
  const dev = (id: string, createdAt: number, isThisSession = false) => ({ id, createdAt, lastSuccessAt: null, isThisSession });
  it('รูปถูก → คืนค่า · ซ่อนฟิลด์เกิน', () => {
    expect(parsePushServer({ available: true, vapidPublicKey: 'k', preview: 'hidden', devices: [dev('a', 1)] })).toEqual({ preview: 'hidden', devices: [dev('a', 1)] });
  });
  it.each([[null], [{}], [{ preview: 'x', devices: [] }], [{ preview: 'full', devices: 'no' }], [{ preview: 'full', devices: [{ id: 1 }] }]])('รูปผิด %j → null', (v) => {
    expect(parsePushServer(v)).toBeNull();
  });
  it('เครื่องนี้ขึ้นก่อน แล้วใหม่ → เก่า · หัวข้อรายการเมื่อ ≥ 2', () => {
    expect(sortDevices([dev('old', 1), dev('this', 2, true), dev('new', 9)]).map((d) => d.id)).toEqual(['this', 'new', 'old']);
    expect(showDevicesTitle(1)).toBe(false);
    expect(showDevicesTitle(2)).toBe(true);
  });
});

describe('shouldShowPrompt (D4)', () => {
  const base: PromptEnv = { available: true, standalone: true, support: 'ok', view: 'off', dismissed: false };
  it('ครบเงื่อนไข = แสดง (off และ enabling)', () => {
    expect(shouldShowPrompt(base)).toBe(true);
    expect(shouldShowPrompt({ ...base, view: 'enabling' })).toBe(true);
  });
  it.each([
    ['ไม่ใช่ standalone', { standalone: false }],
    ['ไม่มี env', { available: false }],
    ['ไม่รองรับ', { support: 'unsupported' as const }],
    ['iPhone ยังไม่ติดตั้ง', { support: 'ios-install' as const }],
    ['เปิดแล้ว', { view: 'on' as const }],
    ['ถูกบล็อก', { view: 'blocked' as const }],
    ['กำลังตรวจ', { view: 'checking' as const }],
    ['เคยปิดแล้ว', { dismissed: true }],
  ])('%s = ไม่แสดง', (_n, over) => {
    expect(shouldShowPrompt({ ...base, ...over })).toBe(false);
  });
  it('คีย์ localStorage คงที่', () => {
    expect(PUSH_PROMPT_KEY).toBe('mm_push_prompt_dismissed');
  });
});
