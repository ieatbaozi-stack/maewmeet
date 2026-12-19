// DELETE /api/me/push/subscription/:id — ลบเครื่องของตัวเอง (ของคนอื่น/ไม่มี = 404) · ADR 0018 §3 · เจ้าของ: Platform
import { dataCtx } from '@/lib/data/context';
import { deleteMyPushSubscription, pushSubscriptionIdParamsSchema } from '@/lib/data/services/push';
import { route } from '../../../../_lib/route';

export const DELETE = route({
  method: 'DELETE',
  path: '/api/me/push/subscription/:id',
  params: pushSubscriptionIdParamsSchema,
  handler: ({ actor, params, req, now }) => deleteMyPushSubscription(actor, params.id, dataCtx(req, now)),
});
