// R0-5: env ล้มพร้อมชื่อตัวแปรเมื่อขาด/ผิด และข้อความไม่มีค่าลับ (ARCHITECTURE §7 · ADR 0002 §7.1)
import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { EnvError, assertEnv, configuredAppOrigin, getEnv, loadEnv, readPepperEnv, resetEnvCache, trustsProxyHeaders } from '@/lib/shared/env';

const SECRET_32 = randomBytes(32).toString('base64');
const CRON = 'cron-' + randomBytes(16).toString('hex');

const devEnv = () => ({
  TURSO_DATABASE_URL: 'file:./local.db',
  APP_SECRET: SECRET_32,
  CRON_SECRET: CRON,
});

function catchEnvError(source: Record<string, string | undefined>): EnvError {
  try {
    loadEnv(source);
  } catch (e) {
    expect(e).toBeInstanceOf(EnvError);
    return e as EnvError;
  }
  throw new Error('loadEnv ควรล้ม');
}

describe('loadEnv — dev/test profile', () => {
  it('ค่าครบ → ผ่าน พร้อมค่าดีฟอลต์', () => {
    const env = loadEnv(devEnv());
    expect(env.TURSO_DATABASE_URL).toBe('file:./local.db');
    expect(env.TURSO_AUTH_TOKEN).toBeUndefined();
    expect(env.LOG_LEVEL).toBe('info');
    expect(env.PIN_PEPPER_CURRENT_VERSION).toBeUndefined(); // R0 ยังไม่บังคับ
  });

  it('ขาดตัวแปรต้องมี → EnvError ระบุชื่อครบทุกตัว', () => {
    const e = catchEnvError({});
    expect([...e.variables].sort()).toEqual(['APP_SECRET', 'CRON_SECRET', 'TURSO_DATABASE_URL']);
    expect(e.message).toContain('missing: ');
    for (const name of ['TURSO_DATABASE_URL', 'APP_SECRET', 'CRON_SECRET']) expect(e.message).toContain(name);
  });

  it('ค่าว่าง (บรรทัด `X=` ใน .env) นับเป็นขาด', () => {
    const e = catchEnvError({ ...devEnv(), APP_SECRET: '', CRON_SECRET: '   ' });
    expect([...e.variables].sort()).toEqual(['APP_SECRET', 'CRON_SECRET']);
    expect(e.message).toMatch(/missing: .*APP_SECRET/);
  });

  it('ค่าผิดรูป → ระบุชื่อ แต่ข้อความไม่มีค่าที่ส่งมา (ห้ามพิมพ์ความลับ)', () => {
    const shortCron = 'short-' + randomBytes(3).toString('hex'); // < 16 ตัว
    const weakSecret = Buffer.from('only-16-bytes!!!').toString('base64'); // base64 แต่ < 32 ไบต์
    const badUrl = 'postgres://user:hunter2@db.example/x';
    const e = catchEnvError({
      TURSO_DATABASE_URL: badUrl,
      APP_SECRET: weakSecret,
      CRON_SECRET: shortCron,
      APP_ORIGIN: 'https://x.test/path?token=leak',
    });
    expect([...e.variables].sort()).toEqual(['APP_ORIGIN', 'APP_SECRET', 'CRON_SECRET', 'TURSO_DATABASE_URL']);
    for (const value of [shortCron, weakSecret, badUrl, 'hunter2', 'token=leak']) {
      expect(e.message).not.toContain(value);
      expect(String(e.stack)).not.toContain(value);
    }
    expect(e.message).toContain('invalid: ');
  });

  it('ตัวแปรอื่นที่ไม่เกี่ยว (ความลับใด ๆ ใน process.env) ไม่โผล่ในข้อความ', () => {
    const e = catchEnvError({ SOME_TOKEN: 'super-secret-value-123', APP_SECRET: SECRET_32 });
    expect(e.message).not.toContain('super-secret-value-123');
    expect(e.message).not.toContain(SECRET_32);
  });

  it('LOG_LEVEL นอกชุด → ล้ม', () => {
    const e = catchEnvError({ ...devEnv(), LOG_LEVEL: 'trace' });
    expect([...e.variables]).toEqual(['LOG_LEVEL']);
  });
});

describe('loadEnv — deployed profile (VERCEL_ENV=production|preview)', () => {
  const prodEnv = () => ({
    VERCEL_ENV: 'production',
    TURSO_DATABASE_URL: 'libsql://maewmeet-x.turso.io',
    TURSO_AUTH_TOKEN: 'tok-' + randomBytes(8).toString('hex'),
    APP_SECRET: SECRET_32,
    CRON_SECRET: CRON,
    APP_ORIGIN: 'https://maewmeet.vercel.app',
  });

  it('ค่าครบ → ผ่าน', () => {
    expect(loadEnv(prodEnv()).APP_ORIGIN).toBe('https://maewmeet.vercel.app');
  });

  it('prod ห้าม file: และต้องมี TURSO_AUTH_TOKEN + APP_ORIGIN', () => {
    const e = catchEnvError({ ...prodEnv(), TURSO_DATABASE_URL: 'file:./local.db', TURSO_AUTH_TOKEN: '', APP_ORIGIN: '' });
    expect([...e.variables].sort()).toEqual(['APP_ORIGIN', 'TURSO_AUTH_TOKEN', 'TURSO_DATABASE_URL']);
  });

  it('preview ใช้ VERCEL_URL แทน APP_ORIGIN ได้', () => {
    const env = loadEnv({ ...prodEnv(), VERCEL_ENV: 'preview', APP_ORIGIN: '', VERCEL_URL: 'maewmeet-git-r0.vercel.app' });
    expect(configuredAppOrigin(env)).toBe('https://maewmeet-git-r0.vercel.app');
  });

  it('dev profile ยอมให้ไม่มี token/origin', () => {
    expect(configuredAppOrigin(loadEnv(devEnv()))).toBeUndefined();
  });
});

describe('readPepperEnv (ประกาศชนิดไว้ — R1 บังคับ)', () => {
  const pepper = randomBytes(32).toString('base64');

  it('ครบ → ok พร้อมเวอร์ชัน', () => {
    const r = readPepperEnv({ PIN_PEPPER_CURRENT_VERSION: '1', PIN_PEPPER_V1: pepper });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.currentVersion).toBe(1);
      expect(r.versions.get(1)?.length).toBe(32);
    }
  });

  it('ไม่มี/สั้น/เวอร์ชันไม่ตรง → ไม่ ok และคืนเฉพาะชื่อ ไม่ใช่ค่า', () => {
    expect(readPepperEnv({})).toEqual({ ok: false, problems: ['PIN_PEPPER_CURRENT_VERSION'] });
    const weak = Buffer.from('short').toString('base64');
    const r = readPepperEnv({ PIN_PEPPER_CURRENT_VERSION: '2', PIN_PEPPER_V1: pepper, PIN_PEPPER_V2: weak });
    expect(r).toEqual({ ok: false, problems: ['PIN_PEPPER_V2'] });
    expect(JSON.stringify(r)).not.toContain(weak);
    expect(readPepperEnv({ PIN_PEPPER_CURRENT_VERSION: '3', PIN_PEPPER_V1: pepper })).toEqual({
      ok: false,
      problems: ['PIN_PEPPER_V3'],
    });
  });
});

describe('assertEnv — จุด "ล้มตอนเริ่ม" (อ่าน process.env จริง)', () => {
  const KEYS = ['TURSO_DATABASE_URL', 'APP_SECRET', 'CRON_SECRET', 'VERCEL_ENV'] as const;
  const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));
  afterEach(() => {
    for (const k of KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    resetEnvCache();
  });

  it('ขาด CRON_SECRET → โยน EnvError ข้อความบอกชื่อและที่ดูวิธีตั้ง', () => {
    Object.assign(process.env, devEnv());
    delete process.env.VERCEL_ENV;
    delete process.env.CRON_SECRET;
    resetEnvCache();
    expect(() => assertEnv()).toThrow(EnvError);
    expect(() => assertEnv()).toThrow(
      'Invalid environment configuration — missing: CRON_SECRET. See .env.example / docs/OPERATIONS.md',
    );
  });

  it('ครบ → ไม่โยน และ getEnv cache ค่าเดิม', () => {
    Object.assign(process.env, devEnv());
    delete process.env.VERCEL_ENV;
    resetEnvCache();
    expect(() => assertEnv()).not.toThrow();
    expect(getEnv()).toBe(getEnv());
  });
});

describe('trustsProxyHeaders (S4/S5)', () => {
  it('เชื่อเฉพาะเมื่อ VERCEL ถูกตั้ง หรือ TRUST_PROXY_HEADERS=1', () => {
    expect(trustsProxyHeaders({})).toBe(false);
    expect(trustsProxyHeaders({ VERCEL: '' })).toBe(false);
    expect(trustsProxyHeaders({ VERCEL: '0' })).toBe(false);
    expect(trustsProxyHeaders({ TRUST_PROXY_HEADERS: '0' })).toBe(false);
    expect(trustsProxyHeaders({ TRUST_PROXY_HEADERS: 'true' })).toBe(false); // ต้องเป็น '1' ตรงตัว
    expect(trustsProxyHeaders({ VERCEL: '1' })).toBe(true);
    expect(trustsProxyHeaders({ TRUST_PROXY_HEADERS: '1' })).toBe(true);
  });
  it('ทั้งสองตัวเป็น optional ใน schema (ไม่ตั้ง = ผ่าน)', () => {
    expect(() => loadEnv({ TURSO_DATABASE_URL: 'file:./x.db', APP_SECRET: Buffer.alloc(32, 1).toString('base64'), CRON_SECRET: 'x'.repeat(16) })).not.toThrow();
  });
});

describe('env ที่ R13 ลบ (ค้นหาสถานที่/แผนที่)', () => {
  it('ตั้งค่าเก่าค้างไว้ใน env → ไม่ทำให้ล้ม และไม่ถูกส่งออกใน Env', () => {
    const env = loadEnv({
      ...devEnv(),
      PLACE_SEARCH_ENABLED: 'yes',
      NOMINATIM_BASE_URL: 'http://nominatim.example.com',
      NOMINATIM_CONTACT: 'x@example.invalid',
      NEXT_PUBLIC_MAP_TILE_URL: 'https://tile.example/{z}/{x}/{y}.png',
      NEXT_PUBLIC_MAP_ATTRIBUTION: 'x',
    }) as Record<string, unknown>;
    for (const k of ['PLACE_SEARCH_ENABLED', 'NOMINATIM_BASE_URL', 'NOMINATIM_CONTACT', 'NEXT_PUBLIC_MAP_TILE_URL', 'NEXT_PUBLIC_MAP_ATTRIBUTION']) {
      expect(k in env, k).toBe(false);
    }
  });
});

// ───────── Web Push (ADR 0018 §8): VAPID ครบ 3 = เปิด · ไม่มีเลย = ปิด · มีบางตัว/ผิดรูป = EnvError (ไม่มีค่าในข้อความ) ─────────
describe('loadEnv — VAPID_*', async () => {
  const { generateVAPIDKeys } = await import('web-push');
  const { vapidConfig } = await import('@/lib/integrations/push/config');
  const keys = generateVAPIDKeys();
  const other = generateVAPIDKeys();
  const full = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'https://maewmeet.vercel.app' };

  it('ไม่มีเลย = ผ่าน และช่องทางปิด · ครบ = เปิด (dev และ deployed)', () => {
    expect(vapidConfig(loadEnv(devEnv()))).toBeNull();
    const c = vapidConfig(loadEnv({ ...devEnv(), ...full }));
    expect(c).toMatchObject({ publicKey: keys.publicKey, subject: full.VAPID_SUBJECT });
    expect(c!.keyFingerprint).toMatch(/^[0-9a-f]{32}$/);
    expect(vapidConfig(loadEnv({ ...devEnv(), ...full, VAPID_SUBJECT: 'mailto:ops@example.com' }))).not.toBeNull();
    const deployed = { ...devEnv(), TURSO_DATABASE_URL: 'libsql://maewmeet-x.turso.io', TURSO_AUTH_TOKEN: 't', APP_ORIGIN: 'https://maewmeet.vercel.app', VERCEL_ENV: 'production' };
    expect(vapidConfig(loadEnv(deployed))).toBeNull();
    expect(vapidConfig(loadEnv({ ...deployed, ...full }))).not.toBeNull();
  });

  it('มีบางตัว → EnvError ระบุชื่อที่ขาด · ไม่มีค่าในข้อความ', () => {
    const e = catchEnvError({ ...devEnv(), VAPID_PUBLIC_KEY: keys.publicKey });
    expect([...e.variables].sort()).toEqual(['VAPID_PRIVATE_KEY', 'VAPID_SUBJECT']);
    expect(e.message).not.toContain(keys.publicKey);
    const e2 = catchEnvError({ ...devEnv(), VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: full.VAPID_SUBJECT });
    expect([...e2.variables]).toEqual(['VAPID_PUBLIC_KEY']);
    expect(e2.message).not.toContain(keys.privateKey);
  });

  it('ผิดรูป: คีย์ผิดขนาด/ไม่ใช่ base64url · คู่คีย์ไม่ตรงกัน · subject http:/localhost/ข้อความ → EnvError ไม่มีค่า', () => {
    const cases: [Record<string, string>, string][] = [
      [{ VAPID_PUBLIC_KEY: 'abc' }, 'VAPID_PUBLIC_KEY'],
      [{ VAPID_PRIVATE_KEY: keys.privateKey + '=' }, 'VAPID_PRIVATE_KEY'],
      [{ VAPID_PUBLIC_KEY: other.publicKey }, 'VAPID_PUBLIC_KEY'],
      [{ VAPID_SUBJECT: 'http://maewmeet.vercel.app' }, 'VAPID_SUBJECT'],
      [{ VAPID_SUBJECT: 'https://localhost' }, 'VAPID_SUBJECT'],
      [{ VAPID_SUBJECT: 'https://127.0.0.1' }, 'VAPID_SUBJECT'],
      [{ VAPID_SUBJECT: 'owner' }, 'VAPID_SUBJECT'],
    ];
    for (const [over, name] of cases) {
      const e = catchEnvError({ ...devEnv(), ...full, ...over });
      expect(e.variables, JSON.stringify(over)).toContain(name);
      expect(e.message).not.toContain(keys.privateKey);
      for (const v of Object.values(over)) if (v.length > 8) expect(e.message).not.toContain(v);
    }
  });

  it('ค่าว่าง (บรรทัด X= ใน .env.example) = ไม่ได้ตั้ง', () => {
    expect(vapidConfig(loadEnv({ ...devEnv(), VAPID_PUBLIC_KEY: '', VAPID_PRIVATE_KEY: ' ', VAPID_SUBJECT: '' }))).toBeNull();
  });

  it('S4: คีย์ทดสอบ e2e ใช้ได้ใน dev/test แต่ต้องล้ม (EnvError) บน preview และ production โดยไม่พิมพ์ค่าคีย์', async () => {
    const { E2E_VAPID } = await import('../e2e/support/env');
    const e2eKeys = {
      VAPID_PUBLIC_KEY: E2E_VAPID.publicKey,
      VAPID_PRIVATE_KEY: E2E_VAPID.privateKey,
      VAPID_SUBJECT: E2E_VAPID.subject,
    };
    expect(vapidConfig(loadEnv({ ...devEnv(), ...e2eKeys }))?.publicKey).toBe(E2E_VAPID.publicKey);
    const deployedBase = {
      ...devEnv(),
      TURSO_DATABASE_URL: 'libsql://maewmeet-x.turso.io',
      TURSO_AUTH_TOKEN: 't',
      APP_ORIGIN: 'https://maewmeet.vercel.app',
    };
    for (const vercelEnv of ['preview', 'production'] as const) {
      const e = catchEnvError({ ...deployedBase, VERCEL_ENV: vercelEnv, ...e2eKeys });
      expect(e.variables).toContain('VAPID_PUBLIC_KEY');
      expect(e.message).not.toContain(E2E_VAPID.publicKey);
      expect(e.message).not.toContain(E2E_VAPID.privateKey);
    }
  });
});
