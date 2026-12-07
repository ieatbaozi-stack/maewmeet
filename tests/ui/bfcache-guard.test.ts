// L2: หน้าที่ถูกกู้จาก bfcache (pageshow persisted) ต้องโหลดใหม่ · โหลดปกติไม่ทำอะไร · ติดตั้งใน (app) layout
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shouldReloadOnPageshow } from '@/components/shell/BfcacheGuard';

describe('BfcacheGuard', () => {
  it('persisted=true → โหลดใหม่', () => expect(shouldReloadOnPageshow({ persisted: true })).toBe(true));
  it('persisted=false/ไม่มี (โหลดปกติ) → ไม่ทำอะไร', () => {
    expect(shouldReloadOnPageshow({ persisted: false })).toBe(false);
    expect(shouldReloadOnPageshow({})).toBe(false);
  });
  it('อยู่ใน (app) layout', () => {
    expect(readFileSync('src/app/(app)/layout.tsx', 'utf8')).toContain('<BfcacheGuard />');
  });
});
