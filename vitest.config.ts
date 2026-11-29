// Vitest — เจ้าของ: TEST (#11) (Platform ร่างใน R0 ขั้น 2)
// - unit/integration ทั้งหมดใน tests/**/*.test.ts (รวม tests/calendar/** ของ Calendar & Time)
// - tests/e2e/** เป็นของ Playwright (*.spec.ts · playwright.config.ts) — ไม่ให้ Vitest หยิบไปรัน
// - vite 8: alias @/* จาก tsconfig ด้วย resolve.tsconfigPaths
import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

// เครื่อง dev บน Windows (ไม่ใช่ CI): argon2/libSQL/subprocess ช้ากว่า Linux มาก พอรันขนานเต็ม core เทสต์ timeout สุ่ม
// → ลดจำนวน worker และขยาย timeout เฉพาะกรณีนี้ · CI/Linux ได้ค่าเดิมของ vitest ทุกประการ (ไม่ใช้ retries)
const slowLocal = process.platform === 'win32' && !process.env.CI;
const localTuning = slowLocal
  ? { maxWorkers: Math.max(2, Math.floor(availableParallelism() / 2)), testTimeout: 30_000, hookTimeout: 60_000 }
  : {};

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    ...localTuning,
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**', '.next/**', 'test-results/**', 'playwright-report/**'],
  },
});
