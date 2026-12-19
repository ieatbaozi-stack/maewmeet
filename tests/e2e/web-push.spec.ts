// Web Push (ADR 0018 · WEB_PUSH_CONTRACT §2 · test requirement ข้อ 9) ในเบราว์เซอร์จริง (Chromium):
//   เปิด/ปิดจาก /me (ให้สิทธิ์ notifications ใน context) · สวิตช์ซ่อนรายละเอียด (D2) · ส่งทดสอบ · รายการเครื่อง (ลบเครื่องอื่นได้) · logout → unsubscribe
//   ไม่รองรับ (ไม่มี PushManager) / iPhone ยังไม่ติดตั้ง / ถูกบล็อก → คำแนะนำ · แถบชวน D4: เฉพาะ standalone แล้วปิดแล้วไม่กลับมา
//   requestPermission() = 'default' ไม่ใช่ความล้มเหลว → ได้สิทธิ์ทีหลังแล้วเปิดต่อเอง
//   TH/EN × สว่าง/มืด × 375/390/768 (เลย์เอาต์ + ภาพหน้าจอการ์ดใน test-results/)
// ของจำลอง (ดู support/push.ts): Chromium ของ Playwright subscribe จริงไม่ได้ → pushManager ปลอมที่ระดับหน้า แต่ PUT/GET/DELETE/PATCH ยิงเซิร์ฟเวอร์จริง
//   (endpoint ปลอมอยู่ใน allowlist) · POST /api/me/push/test ถูก mock ไม่ให้เซิร์ฟเวอร์ยิงไป push service จริง · การรับ push จริงทดสอบมือบนเครื่อง (D7)
import type { Page } from '@playwright/test';
import { expect, GOOD_PIN, test } from './support/auth';
import { account, loginApi } from './support/account';
import { E2E_BASE_URL } from './support/env';
import { LOCALES, msg, type Locale } from './support/messages';
import { checkLayout, go, type Theme } from './support/groups';
import { fakeSubscriptionBody, installFakePush } from './support/push';

type Device = Awaited<ReturnType<typeof account>>;
type Dev = { id: string; isThisSession: boolean };
type MyPush = { available: boolean; preview: 'full' | 'hidden'; devices: Dev[] };

const card = (page: Page) => page.getByTestId('me-push');
const myPush = async (d: Device): Promise<MyPush> => {
  const r = await d.context.request.get('/api/me/push');
  expect(r.status(), await r.text()).toBe(200);
  return ((await r.json()) as { data: MyPush }).data;
};
const mockTest = (page: Page) =>
  page.route('**/api/me/push/test', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { sent: 1, failed: 0 } }) }));

async function granted(d: Device, baseURL: string, opts: Parameters<typeof installFakePush>[1] = {}): Promise<void> {
  await d.context.grantPermissions(['notifications'], { origin: baseURL });
  await installFakePush(d.context, { permission: 'granted', ...opts });
}

test.describe('เรื่องราวเต็ม (mobile-390)', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-390', 'เรื่องราวเต็มรันที่ mobile-390 ตัวเดียว · เลย์เอาต์ทุกความกว้างอยู่ท้ายไฟล์');
  });

  for (const locale of LOCALES) {
    test(`${locale}: เปิด → ซ่อนรายละเอียด → ส่งทดสอบ → ลบเครื่องอื่น → ปิดบนเครื่องนี้ (service worker ลงทะเบียนจริง)`, async ({ newDevice, baseURL }) => {
      test.setTimeout(120_000);
      const me = await account(newDevice, baseURL!, { locale, label: 'Push' });
      await granted(me, baseURL!);
      await mockTest(me.page);
      await go(me.page, '/me');

      // service worker จริงถูกลงทะเบียนหลังล็อกอิน (scope /)
      await expect.poll(() => me.page.evaluate(async () => (await navigator.serviceWorker.getRegistration('/'))?.active?.scriptURL ?? null)).toMatch(/\/sw\.js$/);

      await expect(card(me.page)).toHaveAttribute('data-state', 'off');
      await expect(me.page.getByTestId('me-push-status')).toHaveText(msg(locale, 'pushCard.status.off'));
      await me.page.getByTestId('me-push-enable').click();
      await expect(card(me.page)).toHaveAttribute('data-state', 'on');
      await expect(me.page.getByTestId('me-push-status')).toHaveText(msg(locale, 'pushCard.status.on'));

      // เซิร์ฟเวอร์รู้จักเครื่องนี้ (ผูก session นี้)
      let s = await myPush(me);
      expect(s.devices).toHaveLength(1);
      expect(s.devices[0]!.isThisSession).toBe(true);
      expect(s.preview).toBe('full');
      await expect(me.page.getByTestId('me-push-device')).toHaveCount(1);

      // D2 สวิตช์ซ่อนรายละเอียด → บันทึกทันที
      const sw = me.page.getByTestId('me-push-preview');
      await expect(sw).toHaveAttribute('aria-checked', 'false');
      await sw.click();
      await expect(sw).toHaveAttribute('aria-checked', 'true');
      await expect.poll(async () => (await myPush(me)).preview).toBe('hidden');

      // ส่งทดสอบ (mock)
      await me.page.getByTestId('me-push-test').click();
      await expect(me.page.getByRole('status').filter({ hasText: msg(locale, 'pushCard.testSent') })).toBeVisible();

      // รีโหลด (= เปิดแอปใหม่): ยังเปิดอยู่ · upsert ไม่สร้างแถวซ้ำ
      await go(me.page, '/me');
      await expect(card(me.page)).toHaveAttribute('data-state', 'on');
      await expect(me.page.getByTestId('me-push-preview')).toHaveAttribute('aria-checked', 'true');
      s = await myPush(me);
      expect(s.devices).toHaveLength(1);

      // อีกเครื่อง (session อื่น) ของบัญชีเดียวกัน → โผล่ในรายการ · ลบได้จากเครื่องนี้
      const other = await newDevice();
      expect((await loginApi(other.context.request, me.username, GOOD_PIN)).status).toBe(200);
      const put = await other.context.request.put('/api/me/push/subscription', { headers: { origin: E2E_BASE_URL }, data: fakeSubscriptionBody() });
      expect(put.status(), await put.text()).toBe(200);
      await go(me.page, '/me');
      await expect(me.page.getByTestId('me-push-device')).toHaveCount(2);
      await expect(me.page.getByRole('heading', { name: msg(locale, 'pushCard.devices.title') })).toBeVisible();
      await me.page.locator('[data-testid="me-push-device"][data-this="false"]').getByTestId('me-push-device-remove').click();
      await expect(me.page.getByRole('status').filter({ hasText: msg(locale, 'pushCard.devices.removed') })).toBeVisible();
      await expect(me.page.getByTestId('me-push-device')).toHaveCount(1);
      expect((await myPush(me)).devices).toHaveLength(1);

      // ปิดบนเครื่องนี้ → เบราว์เซอร์ unsubscribe + เซิร์ฟเวอร์ลบแถว
      await me.page.getByTestId('me-push-disable').click();
      await expect(card(me.page)).toHaveAttribute('data-state', 'off');
      expect((await myPush(me)).devices).toHaveLength(0);
      expect(await me.page.evaluate(() => localStorage.getItem('__fake_push_sub'))).toBeNull();
    });

    test(`${locale}: ออกจากระบบ → unsubscribe ฝั่งเครื่องก่อนไป /login`, async ({ newDevice, baseURL }) => {
      const me = await account(newDevice, baseURL!, { locale, label: 'PushOut' });
      await granted(me, baseURL!);
      await go(me.page, '/me');
      await me.page.getByTestId('me-push-enable').click();
      await expect(card(me.page)).toHaveAttribute('data-state', 'on');
      expect(await me.page.evaluate(() => localStorage.getItem('__fake_push_sub'))).not.toBeNull();
      await me.page.getByRole('button', { name: msg(locale, 'me.logout'), exact: true }).click();
      await me.page.waitForURL('**/login');
      expect(await me.page.evaluate(() => localStorage.getItem('__fake_push_sub'))).toBeNull();
    });

    test(`${locale}: ไม่มี PushManager → "ไม่รองรับ" · iPhone ยังไม่ติดตั้ง → ขั้นตอนติดตั้ง 4 ข้อ · ไม่มีปุ่มเปิด`, async ({ newDevice, baseURL }) => {
      const a = await account(newDevice, baseURL!, { locale, label: 'PushNo' });
      await installFakePush(a.context, { noPush: true });
      await go(a.page, '/me');
      await expect(card(a.page)).toHaveAttribute('data-state', 'unsupported');
      await expect(a.page.getByTestId('me-push-unsupported')).toContainText(msg(locale, 'pushCard.unsupported.body'));
      await expect(a.page.getByTestId('me-push-enable')).toHaveCount(0);

      const b = await account(newDevice, baseURL!, { locale, label: 'PushIos' });
      await installFakePush(b.context, { noPush: true, iphone: true });
      await go(b.page, '/me');
      await expect(card(b.page)).toHaveAttribute('data-state', 'ios-install');
      const steps = b.page.getByTestId('me-push-install').locator('ol > li');
      await expect(steps).toHaveCount(4);
      await expect(steps.nth(2)).toHaveText(msg(locale, 'pushCard.install.step3'));
      await expect(b.page.getByTestId('me-push-enable')).toHaveCount(0);
    });

    test(`${locale}: สิทธิ์ถูกบล็อก → คำแนะนำเปิดในตั้งค่าเครื่อง · ไม่มีปุ่มเปิด`, async ({ newDevice, baseURL }) => {
      const a = await account(newDevice, baseURL!, { locale, label: 'PushBlk' });
      await installFakePush(a.context, { permission: 'denied' });
      await go(a.page, '/me');
      await expect(card(a.page)).toHaveAttribute('data-state', 'blocked');
      const box = a.page.getByTestId('me-push-blocked');
      await expect(box).toContainText(msg(locale, 'pushCard.blocked.ios'));
      await expect(box).toContainText(msg(locale, 'pushCard.blocked.android'));
      await expect(a.page.getByTestId('me-push-enable')).toHaveCount(0);
    });
  }

  test('requestPermission() คืน default = ไม่ใช่ error · ได้สิทธิ์ทีหลัง (permissions onchange) แล้วเปิดต่อเอง', async ({ newDevice, baseURL }) => {
    const me = await account(newDevice, baseURL!, { locale: 'en', label: 'PushDef' });
    await installFakePush(me.context, { permission: 'default', requestReturnsDefault: true }); // ยังไม่ grant
    await go(me.page, '/me');
    await expect(card(me.page)).toHaveAttribute('data-state', 'off');
    await me.page.getByTestId('me-push-enable').click();
    await expect(card(me.page)).toHaveAttribute('data-state', 'off');
    await expect(me.page.getByTestId('me-push-error')).toHaveCount(0);
    expect((await myPush(me)).devices).toHaveLength(0);
    await me.context.grantPermissions(['notifications'], { origin: baseURL! });
    await expect(card(me.page)).toHaveAttribute('data-state', 'on');
    expect((await myPush(me)).devices).toHaveLength(1);
  });

  test('แถบชวน D4: ไม่ standalone = ไม่แสดง · standalone = แสดง · "ไม่ต้อง" แล้วไม่กลับมา (รีโหลด/เปิดใหม่)', async ({ newDevice, baseURL }) => {
    const plain = await account(newDevice, baseURL!, { locale: 'th', label: 'PushP0' });
    await granted(plain, baseURL!);
    await go(plain.page, '/');
    await expect(plain.page.locator('main')).toBeVisible();
    await expect(plain.page.getByTestId('push-prompt')).toHaveCount(0);

    const me = await account(newDevice, baseURL!, { locale: 'th', label: 'PushP1' });
    await granted(me, baseURL!, { standalone: true });
    await go(me.page, '/');
    const bar = me.page.getByTestId('push-prompt');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText(msg('th', 'pushPrompt.text'));
    await me.page.getByTestId('push-prompt-dismiss').click();
    await expect(bar).toHaveCount(0);
    await go(me.page, '/');
    await expect(me.page.locator('main')).toBeVisible();
    await expect(bar).toHaveCount(0);
    await go(me.page, '/me'); // เปิดจากการ์ดใน /me ได้เสมอ
    await expect(card(me.page)).toHaveAttribute('data-state', 'off');
  });

  test('แถบชวน D4: กด "เปิดแจ้งเตือน" → ลงทะเบียนเครื่อง · แถบหาย', async ({ newDevice, baseURL }) => {
    const me = await account(newDevice, baseURL!, { locale: 'en', label: 'PushP2' });
    await granted(me, baseURL!, { standalone: true });
    await go(me.page, '/');
    await me.page.getByTestId('push-prompt-enable').click();
    await expect(me.page.getByTestId('push-prompt')).toHaveCount(0);
    await expect.poll(async () => (await myPush(me)).devices.length).toBe(1);
  });
});

// ───────── เลย์เอาต์ + ภาพหน้าจอ: 375/390/768 × (th·สว่าง | en·มืด) ─────────
const COMBOS: { locale: Locale; theme: Theme }[] = [
  { locale: 'th', theme: 'light' },
  { locale: 'en', theme: 'dark' },
];
for (const { locale, theme } of COMBOS) {
  test(`${locale}/${theme}: การ์ดแจ้งเตือนบนเครื่อง — เปิดอยู่ (2 เครื่อง) · ไม่ล้นจอ · ปุ่ม ≥ 44px · ภาพหน้าจอ`, async ({ newDevice, baseURL }, testInfo) => {
    const me = await account(newDevice, baseURL!, { locale, theme, label: 'PushLy' });
    await granted(me, baseURL!);
    const other = await newDevice();
    expect((await loginApi(other.context.request, me.username, GOOD_PIN)).status).toBe(200);
    expect((await other.context.request.put('/api/me/push/subscription', { headers: { origin: E2E_BASE_URL }, data: fakeSubscriptionBody() })).status()).toBe(200);
    await go(me.page, '/me');
    await me.page.getByTestId('me-push-enable').click();
    await expect(card(me.page)).toHaveAttribute('data-state', 'on');
    await expect(me.page.getByTestId('me-push-device')).toHaveCount(2);
    await checkLayout(me.page, testInfo, 'push-card-on', locale, theme);
    await card(me.page).screenshot({ path: testInfo.outputPath(`push-card-on-${locale}-${theme}-${testInfo.project.name}.png`), animations: 'disabled' });
  });

  test(`${locale}/${theme}: การ์ด iPhone ยังไม่ติดตั้ง · ถูกบล็อก · แถบชวน — ไม่ล้นจอ · ปุ่ม ≥ 44px · ภาพหน้าจอ`, async ({ newDevice, baseURL }, testInfo) => {
    const ios = await account(newDevice, baseURL!, { locale, theme, label: 'PushLy2' });
    await installFakePush(ios.context, { noPush: true, iphone: true });
    await go(ios.page, '/me');
    await expect(card(ios.page)).toHaveAttribute('data-state', 'ios-install');
    await checkLayout(ios.page, testInfo, 'push-card-ios', locale, theme);
    await card(ios.page).screenshot({ path: testInfo.outputPath(`push-card-ios-${locale}-${theme}-${testInfo.project.name}.png`), animations: 'disabled' });

    const blk = await account(newDevice, baseURL!, { locale, theme, label: 'PushLy3' });
    await installFakePush(blk.context, { permission: 'denied' });
    await go(blk.page, '/me');
    await expect(card(blk.page)).toHaveAttribute('data-state', 'blocked');
    await checkLayout(blk.page, testInfo, 'push-card-blocked', locale, theme);
    await card(blk.page).screenshot({ path: testInfo.outputPath(`push-card-blocked-${locale}-${theme}-${testInfo.project.name}.png`), animations: 'disabled' });

    const home = await account(newDevice, baseURL!, { locale, theme, label: 'PushLy4' });
    await granted(home, baseURL!, { standalone: true });
    await go(home.page, '/');
    await expect(home.page.getByTestId('push-prompt')).toBeVisible();
    await checkLayout(home.page, testInfo, 'push-prompt', locale, theme);
    await home.page.getByTestId('push-prompt').screenshot({ path: testInfo.outputPath(`push-prompt-${locale}-${theme}-${testInfo.project.name}.png`), animations: 'disabled' });
  });
}
