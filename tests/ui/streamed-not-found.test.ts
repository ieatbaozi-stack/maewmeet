// Perf/UX regression (React #419): ตัวโหลดข้อมูลหน้ากลุ่ม/นัดห้ามเรียก notFound() — หน้าอยู่ใต้ loading.tsx (streaming)
// notFound() ที่โยนหลังส่งโครงหน้าแล้วทำให้ Suspense boundary ล้มฝั่งเซิร์ฟเวอร์ → เบราว์เซอร์รายงาน "Minified React error #419" เป็น pageerror (เป็นระยะ ตามจังหวะ)
// หน้าต้องเรนเดอร์หน้า not-found เองเมื่อตัวโหลดคืน null (เนื้อหา/สิทธิ์เท่าเดิม)
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('not-found แบบไม่โยน (streaming)', () => {
  for (const f of ['src/app/(app)/groups/_lib/load.ts', 'src/app/(app)/appointments/_lib/load.ts']) {
    it(`${f} ไม่ import notFound จาก next/navigation`, () => {
      expect(read(f)).not.toMatch(/import\s*\{[^}]*\bnotFound\b[^}]*\}\s*from\s*"next\/navigation"/);
    });
  }
  for (const [f, comp] of [
    ['src/app/(app)/groups/[gid]/page.tsx', '<NotFound />'],
    ['src/app/(app)/groups/[gid]/settings/page.tsx', '<NotFound />'],
    ['src/app/(app)/groups/[gid]/appointments/page.tsx', '<NotFound />'],
    ['src/app/(app)/appointments/[id]/page.tsx', '<AppointmentGone />'],
  ] as const) {
    it(`${f} เรนเดอร์ ${comp} เมื่อโหลดไม่ได้`, () => {
      expect(read(f)).toContain(comp);
    });
  }
});

describe('noindex เมื่อเรนเดอร์ not-found เอง (L1)', () => {
  for (const f of [
    'src/app/(app)/groups/[gid]/page.tsx',
    'src/app/(app)/groups/[gid]/settings/page.tsx',
    'src/app/(app)/groups/[gid]/appointments/page.tsx',
    'src/app/(app)/appointments/[id]/page.tsx',
  ]) {
    it(`${f} generateMetadata มี robots index:false`, () => {
      expect(read(f)).toMatch(/robots: \{ index: false, follow: false \}/);
    });
  }
  it('หน้ากลุ่ม/นัดที่โหลดไม่ได้ไม่คืนชื่อ (title มาเฉพาะเมื่อโหลดได้)', () => {
    expect(read('src/app/(app)/groups/[gid]/page.tsx')).toMatch(/page \? \{ title: page\.group\.name \} : \{ robots/);
    expect(read('src/app/(app)/appointments/[id]/page.tsx')).toMatch(/view \? \{ title: view\.appointment\.title \} : \{ robots/);
  });
});
