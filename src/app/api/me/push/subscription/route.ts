// PUT /api/me/push/subscription — ลงทะเบียน/อัปเดตเครื่องนี้ (upsert ตาม endpoint · ผูก session ปัจจุบัน) · ADR 0018 §3/§7 · เจ้าของ: Platform
import { dataCtx } from '@/lib/data/context';
import { pushSubscriptionInputSchema, upsertMyPushSubscription } from '@/lib/data/services/push';
import { route } from '../../../_lib/route';

export const PUT = route({
  method: 'PUT',
  path: '/api/me/push/subscription',
  input: pushSubscriptionInputSchema,
  handler: ({ actor, input, req, now }) => upsertMyPushSubscription(actor, input, dataCtx(req, now)),
});
