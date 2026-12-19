// ส่ง Web Push ทันทีหลังตอบ API — ADR 0018 §5 (after() + cron เก็บตก) · เรียกจาก notify() หลังเขียนแถว outbox
//  - after() ทำงานหลังตอบผู้ใช้ = หลัง commit ของธุรกรรมเหตุการณ์ (rollback → แถวไม่มี → ไม่ส่งอะไร)
//  - best-effort: ล้มเหลว/ไม่มี request scope (เทสต์, สคริปต์) = แถวยังอยู่ใน outbox และ cron /api/cron/reminders (15 นาที) ส่งต่อ
//  - ไม่ส่งซ้ำ: claimPushOutboxRow จองทีละแถว (แข่งกับ cron ได้ผู้ชนะคนเดียว)
import { after } from 'next/server';
import { getDb } from '@/db/client';
import { clock } from '@/lib/shared/clock';
import { PUSH_DISPATCH } from '@/lib/shared/limits';
import { dispatchWebPush } from './dispatch';

export function dispatchWebPushAfterResponse(outboxIds: readonly string[]): void {
  if (outboxIds.length === 0) return;
  const ids = [...outboxIds];
  try {
    after(async () => {
      const startedAt = clock.now();
      try {
        await dispatchWebPush(getDb(), startedAt, { ids, shouldStop: () => clock.now() - startedAt >= PUSH_DISPATCH.afterResponseBudgetMs });
      } catch (e) {
        console.error(`[push] immediate dispatch failed ${e instanceof Error ? e.name : typeof e}`);
      }
    });
  } catch {
    // ไม่มี request scope — ปล่อยให้ cron ส่ง
  }
}
