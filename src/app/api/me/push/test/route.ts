// POST /api/me/push/test — ส่งแจ้งเตือนทดสอบไปเครื่องของ session นี้ (ไม่เขียนกระดิ่ง) · ADR 0018 §3 · เจ้าของ: Platform
import { dataCtx } from '@/lib/data/context';
import { sendMyTestPush } from '@/lib/data/services/push';
import { route } from '../../../_lib/route';

export const POST = route({
  method: 'POST',
  path: '/api/me/push/test',
  handler: ({ actor, req, now }) => sendMyTestPush(actor, dataCtx(req, now)),
});
