// R6E-10 + Perf/UX L2–L5 — สัญญาณโหลด (E12) แบบแมว
//   ไม่มีกล่อง skeleton / ข้อความ "กำลังโหลด" ที่มองเห็น / เส้น progress ด้านบน (ของเดิมถูกถอดแล้ว)
//   โหลดช้า (หน่วง route) → แมว (.mm-loader role=status) โผล่ · โหลดเร็ว → ไม่เห็นแมว (opacity 0 ตลอด) · จุดที่ client คุม โผล่แล้วค้างขั้นต่ำ
//   ปุ่มที่กำลังส่ง: วงหมุน + aria-busy + disabled + ความกว้างคงที่ + กดซ้ำไม่ส่งซ้ำ (ไม่เปลี่ยน)
//   reduced-motion: แมวนิ่ง (ยังโผล่หลังหน่วง) · วงหมุนไม่หมุน · transition ของ sheet ≤ 200 ms เฉพาะ transform/opacity
import { expect, test } from './support/auth';
import { addButton, openCalendar } from './support/calendar-ui';
import { watchConsole } from './support/fixtures';
import { go } from './support/groups';
import { msg, type Locale } from './support/messages';
import { daysAhead, isHydration, makeScene } from './support/appt';

const locale: Locale = 'th';
const T = (k: string, v?: Record<string, string | number>) => msg(locale, k, v);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const CAL_API = (u: URL) => /^\/api\/groups\/[^/]+\/calendar$/.test(u.pathname);

/** ของที่ถอดออกแล้ว (Perf/UX L2–L5) ต้องไม่อยู่ใน DOM เลย */
const REMOVED = '[data-testid="nav-progress"], .nav-progress-bar, [data-testid="skeleton-hold"], [class*="skeleton"], .loading-note, [data-nav-loading]';

test.describe('R6E-10 + Perf/UX โหลดแบบแมว', () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-390', 'รันที่ mobile-390 ตัวเดียว');
  });

  test('L2/L5: โหลดช้า = แมวทั้งหน้าโผล่ · ไม่มีกล่อง/ข้อความโหลดที่เห็น/เส้น progress', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    const problems = watchConsole(a);
    await go(a, '/');
    await expect(a.locator(REMOVED), 'ไม่มีของเดิมที่ถอดแล้วในหน้าปกติ').toHaveCount(0);
    const nav = a.getByRole('navigation', { name: T('nav.label') });

    await a.route((u) => u.pathname === '/calendar', async (route) => {
      await sleep(1500);
      await route.continue();
    });
    const t0 = Date.now();
    await nav.getByRole('link', { name: T('nav.calendar'), exact: true }).click();
    const loader = a.getByTestId('page-loading');
    // แมวโผล่หลังหน่วง ~200 ms (CSS) แล้ว opacity ขึ้นเป็น 1 · วัดจากเวลาคลิก ไม่ผูกกับเครื่อง (ขอบบนใจกว้างกว่า 1.5 s ที่หน่วง)
    await expect(loader).toHaveCSS('opacity', '1', { timeout: 1400 });
    expect(Date.now() - t0, 'แมวโผล่ก่อนหน้าใหม่มา (route ยังหน่วงอยู่)').toBeLessThan(1500);
    await expect(loader).toHaveAttribute('role', 'status');
    await expect(loader.locator('svg.mm-cat')).toBeVisible();
    expect(await loader.locator('.mm-cat > g').evaluate((el) => getComputedStyle(el).animationName), 'แมวขยับ (ปกติ)').not.toBe('none');
    // ข้อความมีเฉพาะ screen reader (sr-only) · ไม่มีส่วนอื่นในแมวนอกจากภาพ + ข้อความ sr-only · ไม่มีกล่อง (พื้นหลัง/ขอบโปร่งใส)
    await expect(loader.locator('.sr-only')).toHaveText(T('states.loaderLabel'));
    await expect(loader.locator(':scope > :not(svg):not(.sr-only)')).toHaveCount(0);
    const box = await loader.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, border: cs.borderTopWidth, shadow: cs.boxShadow };
    });
    expect(box.bg, 'ไม่มีกล่อง').toBe('rgba(0, 0, 0, 0)');
    expect(box.border).toBe('0px');
    expect(box.shadow).toBe('none');
    // ไม่มีข้อความ "โหลด" ที่ตามองเห็นที่ใดในหน้า (นอก .sr-only) · ไม่มีของเดิมที่ถอดแล้ว
    const visibleLoadingText = await a.evaluate(() => {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const hits: string[] = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const el = (n as Text).parentElement;
        if (el && /โหลด|loading/i.test(n.textContent ?? '') && !el.closest('.sr-only, script, style')) hits.push(n.textContent!.trim());
      }
      return hits;
    });
    expect(visibleLoadingText, 'ไม่มีข้อความโหลดที่มองเห็น').toEqual([]);
    await expect(a.locator(REMOVED), 'ระหว่างโหลดไม่มีกล่อง/เส้น progress').toHaveCount(0);

    await expect(a).toHaveURL(/\/calendar/, { timeout: 8000 });
    await expect(a.getByTestId('page-loading')).toHaveCount(0);
    await a.unroute((u) => u.pathname === '/calendar');
    expect(problems.filter((x) => !isHydration(x)), 'console').toEqual([]);
  });

  test('L3: โหลดเร็ว = ไม่เห็นแมว (หน่วง CSS 200 ms จริง · opacity 0 ก่อนถึงเวลา)', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await openCalendar(a, { gid: scene.gid, view: 'month', date: daysAhead(14) });

    // (ก) กำหนดแน่นอน ไม่ขึ้นกับความเร็วเครื่อง: ตัวโหลดที่เพิ่งใส่เข้า DOM ต้องโปร่งใสทันที และหน่วง 200 ms ก่อนค่อยโผล่ (ใช้ CSS ของแอปจริง)
    const probe = await a.evaluate(async () => {
      const el = document.createElement('div');
      el.className = 'mm-loader';
      el.dataset.size = 'inline';
      el.textContent = 'x';
      document.querySelector('main')!.appendChild(el);
      const cs = getComputedStyle(el);
      const out = { opacityAtInsert: cs.opacity, delay: cs.animationDelay, delayVar: getComputedStyle(document.documentElement).getPropertyValue('--loader-delay').trim() };
      el.remove();
      return out;
    });
    expect(probe.opacityAtInsert, 'เพิ่งโผล่ใน DOM = มองไม่เห็น').toBe('0');
    expect(probe.delay).toBe('0.2s');
    expect(probe.delayVar, '--loader-delay จริง').toMatch(/^(200ms|\.2s|0\.2s)$/);

    // (ข) นำทางเดือนจริง (ไม่หน่วง): ตัวโหลดทุกตัวที่เคยอยู่ใน DOM จะมี opacity > 0 ได้ก็ต่อเมื่ออยู่ใน DOM นานจน CSS หน่วงครบเท่านั้น
    // (กฎนี้เป็นจริงไม่ว่าเครื่องเร็ว/ช้า → ไม่ flaky · เร็ว = ไม่เคยเห็นแมว ช้า = เห็นหลัง ≥ ~200 ms)
    await a.evaluate(() => {
      const w = window as unknown as { __cat: { seen: boolean; violation: string | null; shown: number } };
      w.__cat = { seen: false, violation: null, shown: 0 };
      const born = new WeakMap<Element, number>();
      const sample = () => {
        const now = performance.now();
        for (const el of document.querySelectorAll('.mm-loader')) {
          if (!born.has(el)) { born.set(el, now); w.__cat.seen = true; }
          const op = Number(getComputedStyle(el).opacity);
          if (op > 0.02) {
            w.__cat.shown++;
            if (now - born.get(el)! < 150) w.__cat.violation = `opacity ${op} หลังอยู่ใน DOM เพียง ${Math.round(now - born.get(el)!)} ms`;
          }
        }
      };
      new MutationObserver(sample).observe(document.body, { childList: true, subtree: true });
      setInterval(sample, 10);
    });
    for (let i = 0; i < 3; i++) {
      await a.getByTestId('cal-next').click();
      await expect(a.getByTestId('cal-month')).toBeVisible();
      await expect(a.getByTestId('cal-loading')).toHaveCount(0, { timeout: 8000 });
    }
    const cat = await a.evaluate(() => (window as unknown as { __cat: { seen: boolean; violation: string | null; shown: number } }).__cat);
    expect(cat.violation, 'แมวโผล่ก่อนถึงเวลา').toBeNull();
  });

  test('L3/L4: จุดที่ client คุม — โหลดช้ากว่า 200 ms แล้วแมวโผล่ ค้างขั้นต่ำ 200 ms (200 + 200 = 400 ms จากเริ่มโหลด)', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await openCalendar(a, { gid: scene.gid, view: 'month', date: daysAhead(14) });
    await expect(a.getByTestId('cal-loading')).toHaveCount(0);
    // หน่วงคำตอบปฏิทิน 300 ms (> 200 ms ที่แมวเริ่มโผล่) → เสร็จตอน ~300 ms แต่แมวต้องค้างถึง ~400 ms
    await a.route(CAL_API, async (route) => {
      const res = await route.fetch();
      await sleep(300);
      await route.fulfill({ response: res });
    });
    await a.evaluate(() => {
      const w = window as unknown as { __cat: { on: number; off: number; click: number; maxOpacity: number } };
      w.__cat = { on: 0, off: 0, click: 0, maxOpacity: 0 };
      // เวลาคลิก (capture) = ขอบเริ่มที่แน่นอน: since ของ useLoaderHold ตั้งหลังคลิกเสมอ (แนวทางเดียวกับ #64 — ทนเครื่อง CI ที่ช้า)
      document.addEventListener('click', () => { w.__cat.click = performance.now(); }, { capture: true, once: true });
      const probe = () => {
        const n = performance.now();
        const el = document.querySelector('[data-testid="cal-loading"]');
        if (el) {
          if (!w.__cat.on) w.__cat.on = n;
          w.__cat.maxOpacity = Math.max(w.__cat.maxOpacity, Number(getComputedStyle(el).opacity));
        }
        if (!el && w.__cat.on && !w.__cat.off) w.__cat.off = n;
      };
      new MutationObserver(probe).observe(document.body, { childList: true, subtree: true });
      setInterval(probe, 10);
    });
    await a.getByTestId('cal-next').click();
    await expect(a.getByTestId('cal-loading')).toHaveCount(0, { timeout: 8000 });
    const { on, off, click, maxOpacity } = await a.evaluate(() => (window as unknown as { __cat: { on: number; off: number; click: number; maxOpacity: number } }).__cat);
    expect(on, 'แมวอยู่ใน DOM ระหว่างโหลด').toBeGreaterThan(0);
    expect(click, 'จับเวลาคลิกได้').toBeGreaterThan(0);
    expect(maxOpacity, 'แมวโผล่จริง (ไม่ใช่แค่อยู่ใน DOM ที่ opacity 0)').toBeGreaterThan(0.5);
    // useLoaderHold: since เกิดหลังคลิกเสมอ → แมวหายไม่ก่อน since + 200 (delay) + 200 (hold) = 400 ms → "คลิก → หาย" ≥ 400 ms แน่นอนเชิงตรรกะ
    // ความช้าของ CI ทำให้ค่านี้ "มากขึ้น" เท่านั้น · ลบ 5 ms เผื่อ Date.now (ของแอป) กับ performance.now (ของเทสต์) คนละนาฬิกา
    // ถ้า hold หายไป (แมวหายตอน ~300 ms) off - click ≈ 300 → ล้ม (ขั้นต่ำเท่าก่อนถอด skeleton: 150 + 250 = 400 ms)
    expect(off - click, 'แมวค้างครบ 200 + 200 ms นับจากคลิก').toBeGreaterThanOrEqual(395);
    expect(off - click, 'ไม่ค้างเกินเหตุ (hold ผิดปกติ)').toBeLessThan(2500);
    await a.unroute(CAL_API);
  });

  test('R6E-10: ปุ่มส่งมีวงหมุน + aria-busy · กดซ้ำไม่ส่งซ้ำ · ความกว้างคงที่', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    const D = daysAhead(14);
    await openCalendar(a, { gid: scene.gid, view: 'day', date: D });
    await addButton(a).click();
    const sheet = a.getByRole('dialog');
    const ok = sheet.getByTestId('busy-notice-ok');
    if (await ok.isVisible()) await ok.click();
    const btn = sheet.getByTestId('busy-submit');
    const before = (await btn.boundingBox())!;
    let posts = 0;
    await a.route((u) => u.pathname === '/api/me/busy', async (route) => {
      if (route.request().method() === 'POST') {
        posts++;
        await sleep(1500);
      }
      await route.continue();
    });
    await btn.click();
    await expect(btn).toHaveAttribute('aria-busy', 'true');
    await expect(btn).toBeDisabled();
    await expect(btn.locator('.spinner')).toHaveCount(1);
    await expect(btn).toContainText(T('busy.form.saving'));
    const during = (await btn.boundingBox())!;
    expect(Math.abs(during.width - before.width), 'ความกว้างปุ่มคงที่').toBeLessThanOrEqual(1);
    expect(Math.abs(during.height - before.height), 'ความสูงปุ่มคงที่').toBeLessThanOrEqual(1);
    const anim = await btn.locator('.spinner').evaluate((el) => getComputedStyle(el).animationName);
    expect(anim).not.toBe('none');
    await btn.click({ force: true, trial: false }).catch(() => undefined);
    await expect(sheet).toHaveCount(0, { timeout: 8000 });
    expect(posts, 'ส่งครั้งเดียว').toBe(1);
  });

  test('R6E-10: reduced-motion — ไม่มี animation แต่ยังเห็นสัญญาณ', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await a.emulateMedia({ reducedMotion: 'reduce' });
    await go(a, '/');
    const nav = a.getByRole('navigation', { name: T('nav.label') });
    await a.route((u) => u.pathname === '/calendar', async (route) => {
      await sleep(1500);
      await route.continue();
    });
    await nav.getByRole('link', { name: T('nav.calendar'), exact: true }).click();
    const loader = a.getByTestId('page-loading');
    // แมวยังโผล่หลังหน่วง (--dur = 0 จึงโผล่ทันทีที่ครบ 200 ms) แต่ "นิ่ง" — ไม่มี animation ที่หัว/ตัว/หาง
    await expect(loader).toHaveCSS('opacity', '1', { timeout: 1400 });
    const anims = await loader.evaluate((el) =>
      ['.mm-cat > g', '.mm-cat > path:nth-of-type(1)', '.mm-cat > path:nth-of-type(2)'].map((q) => getComputedStyle(el.querySelector(q)!).animationName),
    );
    expect(anims, 'แมวนิ่ง ไม่มี animation').toEqual(['none', 'none', 'none']);
    expect(await loader.locator('svg.mm-cat').boundingBox(), 'ยังเห็นแมว').not.toBeNull();
    await expect(a).toHaveURL(/\/calendar/, { timeout: 8000 });
    await a.unroute((u) => u.pathname === '/calendar');

    // วงหมุนในปุ่ม: ไม่หมุน (ครึ่งวงนิ่ง)
    await a.route((u) => u.pathname === '/api/me/busy', async (route) => {
      if (route.request().method() === 'POST') await sleep(1500);
      await route.continue();
    });
    await openCalendar(a, { gid: scene.gid, view: 'day', date: daysAhead(14) });
    await addButton(a).click();
    const sheet = a.getByRole('dialog');
    const ok = sheet.getByTestId('busy-notice-ok');
    if (await ok.isVisible()) await ok.click();
    const btn = sheet.getByTestId('busy-submit');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-busy', 'true');
    const sp = await btn.locator('.spinner').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { animation: cs.animationName, w: el.getBoundingClientRect().width };
    });
    expect(sp.animation, 'วงหมุนไม่หมุน').toBe('none');
    expect(sp.w).toBeGreaterThan(0);
    await expect(btn).toContainText(T('busy.form.saving'));

    // transition ปิดเป็น 0 (token --dur* = 0)
    await expect(sheet).toHaveCount(0, { timeout: 8000 });
    const dur = await a.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--dur-fast').trim());
    expect(dur).toMatch(/^0(ms|s)$/);
  });

  test('R6E-10: sheet เปิด/ปิดใช้ transform/opacity ≤ 200 ms', async ({ newDevice, baseURL }) => {
    test.setTimeout(120_000);
    const scene = await makeScene(newDevice, baseURL!, { locale, labels: ['Ann'] });
    const a = scene.members[0]!.page;
    await openCalendar(a, { gid: scene.gid, view: 'day', date: daysAhead(14) });
    await addButton(a).click();
    const sheet = a.getByRole('dialog');
    await expect(sheet).toBeVisible();
    const css = await sheet.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { name: cs.animationName, dur: cs.animationDuration };
    });
    expect(css.name).toMatch(/sheet-in/);
    expect(parseFloat(css.dur) * (css.dur.endsWith('ms') ? 1 : 1000)).toBeLessThanOrEqual(200);
    await a.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  });
});
