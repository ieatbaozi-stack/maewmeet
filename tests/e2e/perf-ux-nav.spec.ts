// Perf/UX — P3 ออกจากระบบแล้วกด Back (#63) · F1 fade สลับหน้า (TabBar ไม่ขยับ + เนื้อหามีแอนิเมชัน · reduced-motion ไม่มี)
//   P3: logout / logout-all ใช้การนำทางเต็มหน้า (window.location.replace) → หน่วยความจำฝั่ง client + router cache หายหมด · กด Back ไม่เห็นข้อมูลคนเดิม
//   F1: ทุกเบราว์เซอร์ใช้ CSS ล้วน — `.main { animation: mm-page-in }` ตอน <main> mount ใหม่ (ไม่มี ViewTransition แล้ว) + html[data-nav-pending] ระหว่างรอ
//   ตรวจผ่าน document.getAnimations() (ไม่ผูกกับเวลาเครื่อง)
import type { Page } from '@playwright/test';
import { expect, test } from './support/auth';
import { go } from './support/groups';
import { msg, type Locale } from './support/messages';
import { makeScene } from './support/appt';

const locale: Locale = 'th';
const T = (k: string) => msg(locale, k);

type Anim = { name: string; duration: number; target: string };
type Rec = { anims: Map<string, Anim>; rects: string[]; stop: boolean; vt: number; pending: { on: boolean; sawOn: number; log: string[] } };
const REC = '__f1';

/** เก็บแอนิเมชันที่ผูกกับ <main> + ตำแหน่ง TabBar ทุกเฟรม + ช่วงที่ html[data-nav-pending] ถูกตั้ง ไว้ที่ window.__f1 */
async function recordFrames(page: Page): Promise<void> {
  await page.evaluate((key) => {
    const w = window as unknown as Record<string, Rec>;
    const rec: Rec = { anims: new Map(), rects: [], stop: false, vt: 0, pending: { on: false, sawOn: 0, log: [] } };
    w[key] = rec;
    (window as unknown as { __oldMain: Element | null }).__oldMain = document.querySelector('main');
    const bar = document.querySelector('nav.tabbar') as HTMLElement;
    const root = document.documentElement;
    // data-nav-pending อาจอยู่แค่ไม่กี่เฟรม (เมื่อมี loading boundary) → ใช้ MutationObserver จับทุกการตั้ง/ถอด ไม่พึ่ง rAF
    new MutationObserver(() => {
      const on = root.hasAttribute('data-nav-pending');
      if (on && !rec.pending.on) rec.pending.sawOn++;
      rec.pending.on = on;
      if (rec.pending.log.length < 40) rec.pending.log.push(`${Math.round(performance.now())}:${on ? 'set' : 'removed'}`);
    }).observe(root, { attributes: true, attributeFilter: ['data-nav-pending'] });
    const tick = () => {
      const r = bar.getBoundingClientRect();
      rec.rects.push(`${r.left},${r.top},${r.width},${r.height}`);
      for (const an of document.getAnimations()) {
        const eff = an.effect as KeyframeEffect | null;
        const pseudo = eff?.pseudoElement ?? '';
        if (pseudo.includes('view-transition')) rec.vt++;
        const t = eff?.target as Element | null;
        if (!t || pseudo) continue;
        const name = (an as CSSAnimation).animationName ?? '';
        if (!name) continue;
        const target = t.tagName.toLowerCase() + (t.closest('main') ? '(main)' : t.closest('nav.tabbar') ? '(tabbar)' : '');
        rec.anims.set(`${target}|${name}`, { name, duration: Number(eff!.getComputedTiming().duration), target });
      }
      if (!rec.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, REC);
}
async function readFrames(page: Page) {
  return page.evaluate((key) => {
    const rec = (window as unknown as Record<string, Rec>)[key]!;
    rec.stop = true;
    const old = (window as unknown as { __oldMain: Element | null }).__oldMain;
    return {
      anims: [...rec.anims.values()],
      rects: rec.rects,
      vt: rec.vt,
      pending: rec.pending,
      mainReplaced: !!old && document.querySelector('main') !== old,
      pendingAttrNow: document.documentElement.hasAttribute('data-nav-pending'),
    };
  }, REC);
}

test.describe('P3: ออกจากระบบแล้วกด Back ไม่เห็นข้อมูลเดิม (#63)', () => {
  for (const kind of ['logout', 'logout-all'] as const) {
    test(`${kind}: นำทางเต็มหน้า · Back → กลับไปหน้าเข้าสู่ระบบ ไม่เห็นชื่อกลุ่ม/ชื่อผู้ใช้เดิม`, async ({ newDevice, baseURL }) => {
      test.setTimeout(120_000);
      const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
      const m = scene.members[0]!;
      const a = m.page;

      // เห็นข้อมูลของคนนี้ในแอปก่อน (กลุ่มที่สร้าง) แล้วไปแท็บ ฉัน
      await go(a, '/groups');
      await expect(a.getByText(scene.groupName).first()).toBeVisible();
      await a.locator('nav.tabbar a[href="/me"]').click();
      await expect(a).toHaveURL(/\/me$/);
      // ตัวติดตามในหน่วยความจำ: นำทางเต็มหน้าเท่านั้นที่ทำให้ค่านี้หาย (SPA navigation ไม่ล้าง window)
      await a.evaluate(() => { (window as unknown as { __mmAlive: boolean }).__mmAlive = true; });

      if (kind === 'logout') {
        await a.getByRole('button', { name: T('me.logout'), exact: true }).click();
      } else {
        await a.getByRole('button', { name: T('me.logoutAll'), exact: true }).click();
        await a.getByRole('dialog').getByRole('button', { name: T('me.logoutAllConfirm.confirm') }).click();
      }
      await expect(a).toHaveURL(/\/login$/);
      expect(await a.evaluate(() => (window as unknown as { __mmAlive?: boolean }).__mmAlive), 'นำทางเต็มหน้า: window ถูกสร้างใหม่').toBeUndefined();

      // Back: ไปหน้าก่อนหน้า (/groups ฯลฯ) ต้องถูกโหลดใหม่จากเซิร์ฟเวอร์ → ไม่มีเซสชัน → เด้งเข้าสู่ระบบ ไม่ใช่หน้าเดิมจาก cache
      await a.goBack();
      await expect(a).toHaveURL(/\/login/, { timeout: 15_000 });
      await expect(a.getByRole('heading', { level: 1 })).toBeVisible();
      const text = await a.evaluate(() => document.body.innerText);
      expect(text, 'ไม่เห็นชื่อกลุ่มเดิม').not.toContain(scene.groupName);
      expect(text, 'ไม่เห็นชื่อผู้ใช้เดิม').not.toContain(m.p.displayName);
      expect(await a.locator('nav.tabbar').count(), 'ไม่มีแถบแท็บของแอป').toBe(0);
      // เซิร์ฟเวอร์ไม่ยอมแล้วจริง
      const res = await m.context.request.get('/api/groups');
      expect(res.status()).toBe(401);
    });
  }
});

const TABS = ['/calendar', '/groups', '/me', '/'] as const;

test.describe('F1: fade สลับหน้า (CSS ล้วน · ไม่มี ViewTransition)', () => {
  test('สลับแท็บทุกครั้ง: <main> ใหม่มี mm-page-in 220 ms · TabBar นิ่งทุกเฟรม · ไม่มี view-transition · ไม่มี pageerror', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    const errors: string[] = [];
    a.on('pageerror', (e) => errors.push(e.message));
    await go(a, '/');
    await expect(a.locator('nav.tabbar')).toBeVisible();
    for (const href of TABS) {
      await recordFrames(a);
      await a.locator(`nav.tabbar a[href="${href}"]`).click();
      await expect(a).toHaveURL(href === '/' ? /\/$/ : new RegExp(`${href}(\\?|$)`));
      await expect(a.locator('main')).toBeVisible();
      await a.waitForTimeout(450); // ให้ fade 220 ms เล่นจบก่อนหยุดเก็บ
      const r = await readFrames(a);
      const ctx = `${href}: ${JSON.stringify(r.anims)}`;
      expect(r.rects.length, `${href} เก็บเฟรมได้`).toBeGreaterThan(5);
      expect(new Set(r.rects).size, `${href} TabBar อยู่ตำแหน่ง/ขนาดเดิมทุกเฟรม`).toBe(1);
      expect(r.mainReplaced, `${href} <main> เป็นตัวใหม่`).toBe(true);
      const fade = r.anims.filter((x) => x.name === 'mm-page-in' && x.target === 'main(main)');
      expect(fade.length, `${href} <main> ใหม่มี mm-page-in (${ctx})`).toBeGreaterThan(0);
      expect(fade.every((x) => x.duration === 220), `${href} mm-page-in = 220 ms (${ctx})`).toBe(true);
      expect(r.anims.filter((x) => x.target.includes('tabbar')), `${href} TabBar ไม่มีแอนิเมชัน`).toEqual([]);
      expect(r.vt, `${href} ไม่มี ::view-transition-*`).toBe(0);
      expect(r.pendingAttrNow, `${href} data-nav-pending ถูกถอดเมื่อเสร็จ`).toBe(false);
    }
    expect(errors, 'pageerror').toEqual([]);
  });

  test('reduced-motion: ไม่มีแอนิเมชันที่มีเวลา (ทุกตัว 0 ms) · TabBar นิ่ง · ไม่มี pageerror', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    const errors: string[] = [];
    a.on('pageerror', (e) => errors.push(e.message));
    await a.emulateMedia({ reducedMotion: 'reduce' });
    await go(a, '/');
    await expect(a.locator('nav.tabbar')).toBeVisible();
    for (const href of ['/me', '/calendar']) {
      await recordFrames(a);
      await a.locator(`nav.tabbar a[href="${href}"]`).click();
      await expect(a).toHaveURL(new RegExp(`${href}(\\?|$)`));
      await expect(a.locator('main')).toBeVisible();
      await a.waitForTimeout(450);
      const r = await readFrames(a);
      expect(new Set(r.rects).size, `${href} TabBar นิ่ง`).toBe(1);
      expect(r.vt).toBe(0);
      expect(r.anims.filter((x) => x.duration > 0), `${href} ไม่มีแอนิเมชันที่ยาว > 0 ms (เจอ: ${JSON.stringify(r.anims)})`).toEqual([]);
    }
    expect(errors, 'pageerror').toEqual([]);
  });

  test('data-nav-pending: NavPending ตั้งตอนคลิกแท็บแล้วถอดเมื่อเสร็จ (RSC หน่วง) · CSS จาง <main> เหลือ 0.55', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await go(a, '/');
    await expect(a.locator('nav.tabbar')).toBeVisible();

    // (ก) CSS: ตั้ง attribute เอง → <main> จางเหลือ 0.55 · ถอด → กลับ 1 (กำหนดแน่นอน ไม่ขึ้นกับจังหวะเครือข่าย)
    const main = a.locator('main').first();
    await expect(main).toHaveCSS('opacity', '1');
    await a.evaluate(() => document.documentElement.setAttribute('data-nav-pending', ''));
    await expect(main).toHaveCSS('opacity', '0.55');
    await a.evaluate(() => document.documentElement.removeAttribute('data-nav-pending'));
    await expect(main).toHaveCSS('opacity', '1');

    // (ข) การเดินสาย: คลิกแท็บขณะ RSC หน่วง 1.2 s → attribute ถูกตั้งอย่างน้อยหนึ่งครั้ง และถูกถอดเมื่อเสร็จ
    await a.route((u) => u.pathname === '/groups', async (route) => {
      await new Promise((r) => setTimeout(r, 1200));
      await route.continue();
    });
    await recordFrames(a);
    await a.locator('nav.tabbar a[href="/groups"]').click();
    await expect(a).toHaveURL(/\/groups$/, { timeout: 8000 });
    await expect(a.locator('main')).toBeVisible();
    await a.waitForTimeout(450);
    const r = await readFrames(a);
    await a.unroute((u) => u.pathname === '/groups');
    expect(r.pending.sawOn, `data-nav-pending ถูกตั้งระหว่างรอ (${JSON.stringify(r.pending.log)})`).toBeGreaterThan(0);
    expect(r.pending.log.at(-1)!.endsWith('removed'), `ถอดเมื่อเสร็จ (${JSON.stringify(r.pending.log)})`).toBe(true);
    expect(r.pendingAttrNow, 'ถอดเมื่อเสร็จ').toBe(false);
  });
});
