// ออกจากระบบ: ปิดแจ้งเตือนที่ค้างในถาด + unsubscribe แบบ best-effort ไม่บล็อก (security S1 · ADR 0018 §2)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unsubscribeBestEffort } from '@/components/push/push-client';

afterEach(() => vi.unstubAllGlobals());

const stub = (reg: unknown) => vi.stubGlobal('navigator', { serviceWorker: { getRegistration: () => (reg instanceof Promise ? reg : Promise.resolve(reg)) } });

describe('unsubscribeBestEffort', () => {
  it('ปิดทุก notification ที่ค้างอยู่ แล้ว unsubscribe', async () => {
    const closed: string[] = [];
    const note = (id: string) => ({ close: () => closed.push(id) });
    let unsub = 0;
    stub({ getNotifications: () => Promise.resolve([note('a'), note('b')]), pushManager: { getSubscription: () => Promise.resolve({ unsubscribe: () => (unsub++, Promise.resolve(true)) }) } });
    await unsubscribeBestEffort();
    expect(closed).toEqual(['a', 'b']);
    expect(unsub).toBe(1);
  });
  it('getNotifications ล้ม → ยัง unsubscribe ต่อ ไม่ throw', async () => {
    let unsub = 0;
    stub({ getNotifications: () => Promise.reject(new Error('x')), pushManager: { getSubscription: () => Promise.resolve({ unsubscribe: () => (unsub++, Promise.resolve(true)) }) } });
    await expect(unsubscribeBestEffort()).resolves.toBeUndefined();
    expect(unsub).toBe(1);
  });
  it('ไม่มี service worker/ไม่มี registration → จบทันที ไม่ throw', async () => {
    vi.stubGlobal('navigator', {});
    await expect(unsubscribeBestEffort()).resolves.toBeUndefined();
    stub(undefined);
    await expect(unsubscribeBestEffort()).resolves.toBeUndefined();
  });
  it('ค้างไม่ตอบ → คืนหลัง timeout (ไม่บล็อกการออก)', async () => {
    stub(new Promise(() => undefined));
    const t0 = Date.now();
    await unsubscribeBestEffort(50);
    expect(Date.now() - t0).toBeLessThan(1000);
  });
});
