// Perf/UX P0/P3 — เวลา "คลิก → ตัวโหลด (skeleton เดิม / แมวใหม่) หายไป = เนื้อหาเห็นเต็ม" เมื่อโหลดช้าตามที่หน่วง
// ใช้เทียบก่อน/หลังด้วย testid เดียวกัน (cal-loading) และวิธีหน่วงเดียวกัน (route.fetch + sleep) → ก่อน = commit 3f57ffc (skeleton ค้างขั้นต่ำ 150+250 ms), หลัง = แมว (200+300 ms)
// รัน (ไม่อยู่ใน CI ปกติ): PERF_NAV=1 PERF_HOLD_OUT=<ไฟล์.json> npx playwright test -c tests/perf/playwright.perf.config.ts tests/perf/loader-hold.spec.ts --reporter=line
import { writeFileSync } from 'node:fs';
import { expect, test } from '../e2e/support/auth';
import { openCalendar } from '../e2e/support/calendar-ui';
import { daysAhead, makeScene } from '../e2e/support/appt';

test.skip(!process.env.PERF_NAV, 'วัดเวลาค้างของตัวโหลด — เปิดด้วย PERF_NAV=1 (ไม่รันใน CI ปกติ)');

const DELAYS = (process.env.PERF_HOLD_DELAYS ?? '0,100,300,1000').split(',').map(Number);
const REPS = Number(process.env.PERF_HOLD_REPS ?? 6);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

test('loader-hold: คลิก → ตัวโหลดหาย เมื่อ API ปฏิทินหน่วง D ms', async ({ newDevice, baseURL }) => {
  const scene = await makeScene(newDevice, baseURL!, { locale: 'th', labels: ['Perf'] });
  const a = scene.members[0]!.page;
  await openCalendar(a, { gid: scene.gid, view: 'month', date: daysAhead(14) });
  const out: Record<string, { median: number; min: number; max: number }> = {};
  for (const d of DELAYS) {
    await a.route((u) => /^\/api\/groups\/[^/]+\/calendar$/.test(u.pathname), async (route) => {
      const res = await route.fetch();
      if (d > 0) await sleep(d);
      await route.fulfill({ response: res });
    });
    const xs: number[] = [];
    for (let i = 0; i < REPS; i++) {
      await a.evaluate(() => {
        const w = window as unknown as { __h: { click: number; off: number; seen: boolean } };
        w.__h = { click: 0, off: 0, seen: false };
        document.addEventListener('click', () => { w.__h.click = performance.now(); }, { capture: true, once: true });
        const probe = () => {
          const el = document.querySelector('[data-testid="cal-loading"]');
          if (el) w.__h.seen = true;
          else if (w.__h.seen && !w.__h.off) w.__h.off = performance.now();
        };
        new MutationObserver(probe).observe(document.body, { childList: true, subtree: true });
        setInterval(probe, 5);
      });
      await a.getByTestId('cal-next').click();
      await expect(a.getByTestId('cal-month')).toBeVisible();
      await a.waitForFunction(() => (window as unknown as { __h: { off: number } }).__h.off > 0 || !document.querySelector('[data-testid="cal-loading"]'));
      const h = await a.evaluate(() => (window as unknown as { __h: { click: number; off: number; seen: boolean } }).__h);
      // ไม่เคยเห็นตัวโหลด (เร็วจนไม่ขึ้น) = 0 ms ที่ต้องรอตัวโหลด → ใช้เวลาเสร็จจริงไม่ได้ จึงบันทึกเป็น 0 แยกไว้
      xs.push(h.seen ? h.off - h.click : 0);
    }
    out[String(d)] = { median: r1(median(xs)), min: r1(Math.min(...xs)), max: r1(Math.max(...xs)) };
    await a.unroute((u) => /^\/api\/groups\/[^/]+\/calendar$/.test(u.pathname));
  }
  console.log('LOADER_HOLD ' + JSON.stringify(out));
  if (process.env.PERF_HOLD_OUT) writeFileSync(process.env.PERF_HOLD_OUT, JSON.stringify(out, null, 2));
});
