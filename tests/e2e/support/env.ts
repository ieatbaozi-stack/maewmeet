// ค่ากลางของ E2E ที่ทั้ง playwright.config.ts และ globalSetup ใช้ร่วมกัน (โหลดในโปรเซสเดียวกัน)
import { createHash, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const E2E_PORT = Number(process.env.E2E_PORT || 3000);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/** CI ตั้ง TURSO_DATABASE_URL (file: ใน runner) · ในเครื่องใช้ไฟล์ชั่วคราวแยกจาก DB dev */
export const E2E_DATABASE_URL = process.env.TURSO_DATABASE_URL || `file:${path.join(tmpdir(), 'maewmeet-e2e.db')}`;

/**
 * คีย์ VAPID **สำหรับทดสอบเท่านั้น** (สร้างด้วย `npx web-push generate-vapid-keys` ครั้งเดียว · ไม่เคยใช้กับ preview/production · ห้ามเอาไปใส่ที่อื่น)
 * ทำให้ช่องทาง Web Push "เปิด" ในเซิร์ฟเวอร์ e2e → การ์ดใน /me ขึ้น · ไม่มีการส่งจริง (Chromium ของ Playwright subscribe จริงไม่ได้ — ดู tests/e2e/support/push.ts)
 * เปลี่ยนค่าที่นี่ = ไม่กระทบสิ่งใดนอกเทสต์ · ไม่ใส่ใน .env.example
 */
export const E2E_VAPID = {
  publicKey: 'BB7H24jIY0K-upXcvmr9JbpPbJlqAuUmzv0Us6VDKffjAozvvbmYRxjyi1GzYEeY2L99Xf6_RmDBHyKEfl2rW7o',
  privateKey: 'rlPTAsUFFui2bDwBPvc_oPVKqkK04xbcDNX_5lJuRT0',
  subject: 'https://maewmeet.test',
} as const;

/**
 * env ขั้นต่ำของ `next start` (src/lib/shared/env.ts ล้มตอนเริ่มถ้าขาด)
 * ความลับใช้ของ CI ถ้ามี ไม่งั้นสุ่มต่อรอบ · APP_ORIGIN = URL ที่เทสต์ใช้จริง (CSRF ของ POST /api/prefs)
 */
export function e2eServerEnv(): Record<string, string> {
  return {
    TURSO_DATABASE_URL: E2E_DATABASE_URL,
    APP_SECRET: process.env.APP_SECRET || randomBytes(32).toString('base64'),
    CRON_SECRET: process.env.CRON_SECRET || randomBytes(24).toString('hex'),
    APP_ORIGIN: E2E_BASE_URL,
    ...e2ePepperEnv(),
    // S4/S5: เทสต์ให้ทุก "เครื่อง" มี IP สมมติผ่าน x-real-ip (tests/e2e/support/auth.ts) → ต้องบอกแอปว่าเชื่อ header นี้ (จำลองว่าอยู่หลัง proxy)
    TRUST_PROXY_HEADERS: '1',
    NEXT_TELEMETRY_DISABLED: '1',
    // Web Push (ADR 0018): คีย์ทดสอบด้านบน
    VAPID_PUBLIC_KEY: E2E_VAPID.publicKey,
    VAPID_PRIVATE_KEY: E2E_VAPID.privateKey,
    VAPID_SUBJECT: E2E_VAPID.subject,
  };
}

/**
 * pepper ของ PIN (R1) — CI ตั้ง PIN_PEPPER_V1 สุ่มต่อรอบมาให้ (ci-env.sh) → ใช้ตามนั้น
 * ในเครื่องที่ไม่ตั้ง: ใช้ค่าทดสอบตายตัว (ไม่ใช่ความลับ) เพราะ DB ไฟล์ชั่วคราวถูกใช้ซ้ำข้ามรอบ และ
 * fingerprint ของ pepper ถูกบันทึกใน DB (ADR 0002 §7.2) — สุ่มใหม่ทุกรอบจะชน FINGERPRINT_MISMATCH
 */
export function e2ePepperEnv(): Record<string, string> {
  const fromEnv = process.env.PIN_PEPPER_V1;
  return {
    PIN_PEPPER_CURRENT_VERSION: process.env.PIN_PEPPER_CURRENT_VERSION || '1',
    PIN_PEPPER_V1: fromEnv || createHash('sha256').update('maewmeet/e2e-test-pepper/not-a-secret').digest('base64'),
  };
}
