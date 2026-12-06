// Perf/UX — P3 ออกจากระบบแล้วกด Back (#63) · F1 fade สลับหน้า (TabBar ไม่ขยับ + เนื้อหามีแอนิเมชัน · reduced-motion ไม่มี)
//   P3: logout / logout-all ใช้การนำทางเต็มหน้า (window.location.replace) → หน่วยความจำฝั่ง client + router cache หายหมด · กด Back ไม่เห็นข้อมูลคนเดิม
//   F1: Chromium ใช้ React <ViewTransition> (src/app/(app)/template.tsx) → ตรวจผ่าน document.getAnimations() ของ ::view-transition-* (ไม่ผูกกับเวลาเครื่อง)
import type { Page } from '@playwright/test';
import { expect, test } from './support/auth';
import { go } from './support/groups';
import { msg, type Locale } from './support/messages';
import { makeScene } from './support/appt';

const locale: Locale = 'th';
const T = (k: string) => msg(locale, k);

type Seen = { pseudo: string; name: string; duration: number }[];

/** เก็บแอนิเมชันของ view transition ทุกเฟรม + ตำแหน่งของ TabBar ทุกเฟรม ไว้ที่ window.__vt */
async function recordFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __vt: { anims: Map<string, { pseudo: string; name: string; duration: number }>; rects: string[]; stop: boolean } };
    w.__vt = { anims: new Map(), rects: [], stop: false };
    const bar = document.querySelector('nav.tabbar') as HTMLElement;
    const tick = () => {
      const r = bar.getBoundingClientRect();
      w.__vt.rects.push(`${r.left},${r.top},${r.width},${r.height}`);
      for (const an of document.getAnimations()) {
        const eff = an.effect as KeyframeEffect | null;
        const pseudo = eff?.pseudoElement ?? '';
        if (!pseudo.includes('view-transition')) continue;
        const name = (an as CSSAnimation).animationName ?? '';
        w.__vt.anims.set(`${pseudo}|${name}`, { pseudo, name, duration: Number(eff!.getComputedTiming().duration) });
      }
      if (!w.__vt.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
async function readFrames(page: Page): Promise<{ anims: Seen; rects: string[] }> {
  return page.evaluate(() => {
    const w = window as unknown as { __vt: { anims: Map<string, { pseudo: string; name: string; duration: number }>; rects: string[]; stop: boolean } };
    w.__vt.stop = true;
    return { anims: [...w.__vt.anims.values()], rects: w.__vt.rects };
  });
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

test.describe('F1: fade สลับหน้า (Chromium · React ViewTransition)', () => {
  test('สลับแท็บ: TabBar ไม่ขยับ/ไม่มีแอนิเมชัน · เนื้อหามีแอนิเมชัน fade+rise', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await go(a, '/');
    await expect(a.locator('nav.tabbar')).toBeVisible();
    await recordFrames(a);
    await a.locator('nav.tabbar a[href="/me"]').click();
    await expect(a.getByTestId('me-privacy')).toBeVisible();
    await a.waitForTimeout(450); // ให้ transition (สูงสุด ~300 ms) เล่นจบก่อนหยุดเก็บ
    const { anims, rects } = await readFrames(a);

    expect(rects.length, 'เก็บเฟรมได้').toBeGreaterThan(5);
    expect(new Set(rects).size, 'TabBar อยู่ตำแหน่ง/ขนาดเดิมทุกเฟรม').toBe(1);
    // เนื้อหา: มี crossfade + ยกขึ้นเล็กน้อย (mm-vt-rise ใช้เฉพาะเนื้อหาใหม่) ด้วยเวลา 220 ms
    const rise = anims.filter((x) => x.name === 'mm-vt-rise' && x.pseudo.includes('view-transition-new'));
    expect(rise.length, `มีแอนิเมชันของเนื้อหา (เจอ: ${JSON.stringify(anims)})`).toBeGreaterThan(0);
    expect(rise[0]!.duration).toBe(220);
    expect(anims.some((x) => x.name === 'mm-vt-fade' && x.pseudo.includes('view-transition-old')), 'หน้าเก่าจางออก').toBe(true);
    // TabBar อยู่นอก crossfade: ไม่มีแอนิเมชัน fade/rise ผูกกับ ::view-transition-*(mm-tabbar)
    expect(anims.filter((x) => x.pseudo.includes('mm-tabbar') && x.name !== ''), 'TabBar ไม่มีแอนิเมชัน').toEqual([]);
  });

  test('reduced-motion: ไม่มีแอนิเมชันที่มีเวลา (ทุกตัว 0 ms) · TabBar ยังนิ่ง', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await a.emulateMedia({ reducedMotion: 'reduce' });
    await go(a, '/');
    await expect(a.locator('nav.tabbar')).toBeVisible();
    await recordFrames(a);
    await a.locator('nav.tabbar a[href="/me"]').click();
    await expect(a.getByTestId('me-privacy')).toBeVisible();
    await a.waitForTimeout(450);
    const { anims, rects } = await readFrames(a);
    expect(new Set(rects).size, 'TabBar นิ่ง').toBe(1);
    expect(anims.filter((x) => x.duration > 0), `ไม่มีแอนิเมชันที่ยาว > 0 ms (เจอ: ${JSON.stringify(anims)})`).toEqual([]);
  });
});
