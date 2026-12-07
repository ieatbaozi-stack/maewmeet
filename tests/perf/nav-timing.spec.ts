// Perf/UX P0 — เวลา "คลิกแท็บ/ลิงก์ → เนื้อหาหลักของหน้าปลายทางขึ้น" บน production build ในเครื่อง (ไม่ใช่ prod)
// รัน (ไม่อยู่ใน CI ปกติ — ต้องตั้ง PERF_NAV=1 และใช้ config แยก):
//   npm run build
//   PERF_NAV=1 PERF_NAV_OUT=<ไฟล์.json> npx playwright test -c tests/perf/playwright.perf.config.ts --reporter=line
// วงจร: หน้าหลัก → ปฏิทิน → กลุ่ม → หน้าหลัก → (กระดิ่ง) แจ้งเตือน → ฉัน → หน้าหลัก · วอร์มอัป WARMUP รอบ แล้ววัด ROUNDS รอบ · รายงานมัธยฐาน/min/max ต่อการเปลี่ยนหน้า
// ตัวจับ "เนื้อหาขึ้น" = element ปลายทางที่เป็นข้อมูลจริงของหน้า (ไม่ใช่ตัวโหลด) — ใช้ตัวจับเดียวกันก่อน/หลังแก้เพื่อเทียบกันได้
//   หน้าหลัก = การ์ดนัดถัดไป · ปฏิทิน = ตารางเดือน · กลุ่ม = ลิงก์กลุ่มที่ seed · แจ้งเตือน = ว่าง/รายการ · ฉัน = เมนูความเป็นส่วนตัวในหน้าฉัน
// เวลาวัดฝั่ง Node (performance.now ก่อนคลิก → locator visible) รวม overhead ของ Playwright คงที่ทุกครั้ง
import { writeFileSync } from 'node:fs';
import { test } from '../e2e/support/auth';
import { createApptApi, daysAhead, makeScene } from '../e2e/support/appt';

const WARMUP = Number(process.env.PERF_NAV_WARMUP ?? 2);
const ROUNDS = Number(process.env.PERF_NAV_ROUNDS ?? 10);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};
const r1 = (n: number) => Math.round(n * 10) / 10;

test.skip(!process.env.PERF_NAV, 'วัดเวลาสลับหน้า — เปิดด้วย PERF_NAV=1 (ไม่รันใน CI ปกติ)');

test('nav-timing: เวลาสลับหน้าหลัก ↔ ปฏิทิน ↔ กลุ่ม ↔ แจ้งเตือน ↔ ฉัน (mobile 390)', async ({ newDevice, baseURL }) => {
  const scene = await makeScene(newDevice, baseURL!, { locale: 'th', labels: ['Perf'] });
  const { page, context } = scene.members[0]!;
  const d = daysAhead(2);
  await createApptApi(context.request, scene.gid, { title: 'Perf นัด', startDate: d, startTime: '19:00', endDate: d, endTime: '21:00' });

  const tab = (href: string) => page.locator(`nav.tabbar a[href="${href}"]`);
  const marks = {
    home: page.getByTestId('home-next-card'),
    calendar: page.getByTestId('cal-month'),
    groups: page.locator(`a[href="/groups/${scene.gid}"]`).first(),
    notifications: page.locator('[data-testid="notif-empty"], [data-testid="notif-list"]').first(),
    me: page.getByTestId('me-privacy'),
  };
  const bell = () => page.getByTestId('bell').filter({ visible: true }).first();
  const steps: { name: string; click: () => Promise<void>; mark: keyof typeof marks }[] = [
    { name: 'home→calendar', click: () => tab('/calendar').click(), mark: 'calendar' },
    { name: 'calendar→groups', click: () => tab('/groups').click(), mark: 'groups' },
    { name: 'groups→home', click: () => tab('/').click(), mark: 'home' },
    { name: 'home→notifications (bell)', click: () => bell().click(), mark: 'notifications' },
    { name: 'notifications→me', click: () => tab('/me').click(), mark: 'me' },
    { name: 'me→home', click: () => tab('/').click(), mark: 'home' },
  ];

  await page.goto('/', { waitUntil: 'networkidle' });
  await marks.home.waitFor({ state: 'visible' });

  const samples = new Map<string, number[]>();
  for (let round = 0; round < WARMUP + ROUNDS; round++) {
    for (const s of steps) {
      const t0 = performance.now();
      await s.click();
      await marks[s.mark].waitFor({ state: 'visible' });
      const ms = performance.now() - t0;
      if (round >= WARMUP) samples.set(s.name, [...(samples.get(s.name) ?? []), ms]);
    }
  }

  const rows = steps.map((s) => {
    const xs = samples.get(s.name)!;
    return { step: s.name, n: xs.length, medianMs: r1(median(xs)), minMs: r1(Math.min(...xs)), maxMs: r1(Math.max(...xs)) };
  });
  console.log(`\nnav-timing mobile-390 (warm-up ${WARMUP}, rounds ${ROUNDS}, local production build)\n${rows.map((r) => `${r.step.padEnd(28)} median=${r.medianMs}ms min=${r.minMs} max=${r.maxMs} n=${r.n}`).join('\n')}\n`);
  const out = process.env.PERF_NAV_OUT;
  if (out) writeFileSync(out, JSON.stringify({ warmup: WARMUP, rounds: ROUNDS, viewport: '390x844', rows }, null, 2));
});
