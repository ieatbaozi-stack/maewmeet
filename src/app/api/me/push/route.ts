// /api/me/push — สถานะ Web Push ของฉัน (GET) · สวิตช์ซ่อนรายละเอียดบนหน้าจอล็อก (PATCH · D2) · ADR 0018 §3 · session ตรวจที่เซิร์ฟเวอร์ · เจ้าของ: Platform
import { dataCtx } from '@/lib/data/context';
import { getMyPush, pushPreviewInputSchema, setMyPushPreview } from '@/lib/data/services/push';
import { route } from '../../_lib/route';

export const GET = route({
  method: 'GET',
  path: '/api/me/push',
  handler: ({ actor, req, now }) => getMyPush(actor, dataCtx(req, now)),
});

export const PATCH = route({
  method: 'PATCH',
  path: '/api/me/push',
  input: pushPreviewInputSchema,
  handler: ({ actor, input, req, now }) => setMyPushPreview(actor, input, dataCtx(req, now)),
});
