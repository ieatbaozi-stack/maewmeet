import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireUser } from "@/app/_lib/session";
import { Aurora } from "@/components/brand";
import { SettingsView } from "@/components/groups/SettingsView";
import { Icon } from "@/components/icons/Icon";
import { Name } from "@/components/Name";
import NotFound from "@/app/not-found";
import { loadGroupSettings } from "../../_lib/load";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("groupSettings");
  // noindex ทุกกรณี (หน้าส่วนตัวของสมาชิก · ครอบคลุมกรณีโหลดไม่ได้ที่เรนเดอร์ not-found เอง) — ไม่โหลดข้อมูลกลุ่มในเมทาดาทา จึงไม่มีอะไรรั่ว
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** ตั้งค่ากลุ่ม — แก้ชื่อ/ช่วงเวลา · สมาชิก · ชวนเพื่อน · โอน admin · ออก/ลบกลุ่ม (ส่วนที่ role ใช้ไม่ได้ถูกซ่อน) */
export default async function GroupSettingsPage({ params }: { params: Promise<{ gid: string }> }) {
  const user = await requireUser();
  const { gid } = await params;
  const loaded = await loadGroupSettings(gid);
  if (loaded === null) return <NotFound />; // เหตุผล: groups/_lib/load.ts
  const { group, invites } = loaded;
  const t = await getTranslations();
  return (
    <>
      <Aurora intensity="soft" />
      <header className="topbar">
        <Link className="icon-btn" href={`/groups/${group.id}`} aria-label={t("groupSettings.back")}>
          <Icon name="chevron-left" />
        </Link>
        <h1 className="title">{t("groupSettings.title")}</h1>
      </header>
      <main className="main settings-main" id="main">
        <p className="muted small settings-sub">
          <Name>{group.name}</Name>
          {group.myRole !== null ? ` · ${t("group.yourRole", { role: group.myRole })}` : null /* super admin ที่ไม่ใช่สมาชิก: ไม่แสดงป้ายบทบาท */}
        </p>
        <SettingsView group={group} invites={invites} myId={user.id} />
      </main>
    </>
  );
}
