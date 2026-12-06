// Perf/UX P1 (PERF_UX_CONTRACT §3): คิวรีอ่านที่ไม่ขึ้นต่อกัน → ส่งรอบเดียวด้วย db.batch (Drizzle + libSQL — 1 round trip ไป Turso)
//  - ใช้เฉพาะการอ่านที่ผู้เรียก "ผ่านด่านสิทธิ์แล้ว" หรือผูก user_id ของผู้เรียกเอง — helper นี้ไม่ตรวจสิทธิ์ และห้ามใช้รวมการอ่านข้อมูลที่ต้องมีสิทธิ์เข้ากับคิวรีตรวจสิทธิ์ (กฎ 6)
//  - libSQL รัน batch เป็นธุรกรรมอ่านเดียว (BEGIN DEFERRED … COMMIT) → ผลทุกคำสั่งมาจาก snapshot เดียวกัน (ไม่แย่กว่าเดิมที่ยิงแยก)
//  - การแปลงแถว = ตัวเดียวกับการ await คิวรีตรง ๆ (Drizzle mapResult ของคิวรีนั้น) → ผลเท่าเดิมทุกไบต์ (เทสต์: tests/platform/perf-ux-batch.test.ts)
//  - ได้ tx (ธุรกรรมแบบโต้ตอบ — ไม่มี batch) → รันทีละคำสั่งในธุรกรรมนั้นตามลำดับ (ไม่ย้ายการอ่านออกจากธุรกรรม)
import type { BatchItem, BatchResponse } from 'drizzle-orm/batch';
import type { Db, DbOrTx } from '@/db/client';

type Items = readonly [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]];

const hasBatch = (db: DbOrTx): db is Db => typeof (db as Partial<Db>).batch === 'function';

export async function readBatch<T extends Items>(db: DbOrTx, queries: T): Promise<BatchResponse<T>> {
  if (hasBatch(db)) return db.batch(queries as unknown as Readonly<[BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]>) as Promise<BatchResponse<T>>;
  const out: unknown[] = [];
  for (const q of queries) out.push(await q);
  return out as BatchResponse<T>;
}
