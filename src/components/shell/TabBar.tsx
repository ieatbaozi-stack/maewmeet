"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { NavPending } from "./NavPending";
import { Icon, type IconName } from "@/components/icons/Icon";

const TABS: readonly { href: string; icon: IconName; label: "home" | "calendar" | "groups" | "me" }[] = [
  { href: "/", icon: "house", label: "home" },
  { href: "/calendar", icon: "calendar", label: "calendar" },
  { href: "/groups", icon: "users", label: "groups" },
  { href: "/me", icon: "user", label: "me" },
];

function isActive(pathname: string, href: string): boolean {
  // หน้า admin เป็นของแท็บ "ฉัน" (ทางเข้าอยู่ในแท็บนั้น)
  if (href === "/me" && (pathname === "/admin" || pathname.startsWith("/admin/"))) return true;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** แถบนำทางล่าง 4 แท็บ (UI_DIRECTION §4) — พื้น --surface-nav (A4) */
export function TabBar() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  return (
    <nav className="tabbar" aria-label={t("label")}>
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          className="tab"
          aria-current={isActive(pathname, tab.href) ? "page" : undefined}
          // F2: prefetch ใช้ค่าปกติ ("auto") — โปรดักชันดึงถึง loading boundary ของแต่ละแท็บเมื่อลิงก์เข้า viewport (กดแล้วเปลี่ยนทันที)
          // ไม่ใช้ prefetch={true}: จะเรนเดอร์เต็มหน้าของทั้ง 4 แท็บบนเซิร์ฟเวอร์ล่วงหน้าและแคชข้อมูลค้าง (ขัดเป้าลดงานหลังบ้าน/#66)
          // กดแท็บที่อยู่หน้านั้นอยู่แล้ว (ไม่มี query) = ไม่ทำอะไร ไม่โหลดซ้ำ
          onClick={(e) => {
            if (pathname === tab.href && window.location.search === "" && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) e.preventDefault();
          }}
        >
          <Icon name={tab.icon} />
          <span>{t(tab.label)}</span>
          <NavPending />
        </Link>
      ))}
    </nav>
  );
}
