import type { ReactNode } from "react";
import { requireUser } from "@/app/_lib/session";
import { PushProvider } from "@/components/push/PushProvider";
import { NotificationsProvider } from "@/components/shell/NotificationsProvider";
import { BfcacheGuard } from "@/components/shell/BfcacheGuard";
import { TabBar } from "@/components/shell/TabBar";
import { getVapidPublicKey } from "@/lib/integrations/push/config";
import { loadUnreadCount } from "./_lib/unread";

/**
 * shell หลังล็อกอิน — ตรวจ session ที่นี่ (ไม่ล็อกอิน → /login · ต้องเปลี่ยน PIN → /set-pin)
 * เลย์เอาต์ไม่เรนเดอร์ซ้ำเมื่อเปลี่ยนหน้าภายใน จึงเรียก requireUser ในแต่ละหน้าด้วย (cache ต่อ request)
 * จำนวนแจ้งเตือนที่ยังไม่อ่านโหลดที่นี่ครั้งเดียว (กระดิ่งทุกแท็บใช้ร่วม) แล้วรีเฟรชฝั่งไคลเอนต์
 * Web Push (ADR 0018): VAPID public key จาก env ส่งเป็น prop (null = ช่องทางปิด → ไม่ลงทะเบียน worker ไม่แสดงการ์ด/แถบชวน)
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireUser();
  const unread = await loadUnreadCount();
  return (
    <NotificationsProvider initialUnread={unread}>
      <PushProvider vapidPublicKey={getVapidPublicKey()}>
        <div className="app">
          {children}
          <TabBar />
          <BfcacheGuard />
        </div>
      </PushProvider>
    </NotificationsProvider>
  );
}
