// F1: เลือกวิธี fade สลับหน้า — WebKit ใช้ CSS fade (ViewTransition ทำ WebKit crash) · เบราว์เซอร์อื่นใช้ crossfade
import { describe, expect, it } from 'vitest';
import { isWebKitUA } from '../../src/app/(app)/_lib/webkit';

describe('isWebKitUA', () => {
  it.each([
    ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'],
    ['iPhone Chrome (CriOS = WebKit)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1'],
    ['iPad', 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1'],
    ['macOS Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'],
  ])('%s = WebKit', (_n, ua) => expect(isWebKitUA(ua)).toBe(true));
  it.each([
    ['Chrome Windows', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'],
    ['Chrome Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'],
    ['Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0'],
    ['Firefox', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0'],
    ['ไม่มี UA', ''],
  ])('%s ไม่ใช่ WebKit', (_n, ua) => expect(isWebKitUA(ua)).toBe(false));
  it('null/undefined ไม่ใช่ WebKit', () => {
    expect(isWebKitUA(null)).toBe(false);
    expect(isWebKitUA(undefined)).toBe(false);
  });
});
