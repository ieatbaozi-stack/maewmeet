import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { CURRENT_GROUP_COOKIE, parseCurrentGroupCookie } from "@/lib/shared/current-group-cookie";
import { getTranslations } from "next-intl/server";
import { getPageUser, requireUser } from "@/app/_lib/session";
import { Aurora, Cat } from "@/components/brand";
import { FlashNotice } from "@/components/groups/Notice";
import { MemberList } from "@/components/groups/MemberList";
import { StepBar } from "@/components/groups/StepBar";
import { computeSteps } from "@/components/groups/steps-model";
import { viewerRole } from "@/components/groups/helpers";
import { Icon } from "@/components/icons/Icon";
import { Name } from "@/components/Name";
import { RememberGroup } from "@/components/calendar/RememberGroup";
import { CreateAppointmentButton } from "@/components/appointments/CreateAppointmentButton";
import NotFound from "@/app/not-found";
import { loadGroupPage } from "../_lib/load";

export async function generateMetadata({ params }: { params: Promise<{ gid: string }> }): Promise<Metadata> {
  // ชื่อกลุ่มเป็นข้อมูลของสมาชิก: ไม่ล็อกอิน/ถูกระงับ/ต้องเปลี่ยน PIN → ใช้ title เริ่มต้น (หน้าเองจะ redirect) ไม่เรียก service ที่จะโยน PolicyError แล้วไป log stack
  const user = await getPageUser().catch(() => null);
  if (!user || user.mustChangePin) return {};
  const { gid } = await params;
  try {
    const page = await loadGroupPage(gid);
    return page ? { title: page.group.name } : { robots: { index: false, follow: false } }; // not-found: noindex เหมือน notFound() · ไม่มีชื่อกลุ่ม
  } catch {
    return {}; // 404/ผิดพลาดอื่น: ให้ตัวหน้าตัดสินเอง (notFound / error boundary) — metadata ไม่ทำให้ request ล้ม
  }
}

/** หน้ากลุ่ม (UX: group) — หัวกลุ่ม · ชวนเพื่อน · สมาชิกพร้อมบทบาท · ที่ว่างของปฏิทิน (R3–R4) */
export default async function GroupPage({ params }: { params: Promise<{ gid: string }> }) {
  const user = await requireUser();
  const { gid } = await params;
  // R15b §3: กลุ่ม + นัดที่กำลังจะถึงผ่านด่านกลุ่มครั้งเดียว (กลุ่มคนเดียว/โหลดนัดไม่ได้ → upcoming = null การ์ดแสดงข้อความ 0)
  // P2: ตรวจสิทธิ์ (requireUser + ด่านกลุ่มใน loadGroupPage) ยังเป็นตัวตัดสิน · ข้อความ/คุกกี้ไม่ขึ้นต่อข้อมูลกลุ่ม → คู่ขนาน
  const [loaded, t, jar] = await Promise.all([loadGroupPage(gid), getTranslations(), cookies()]);
  // คนนอกกลุ่ม/ไม่มีกลุ่ม/id เพี้ยน/กลุ่มที่ลบแล้ว → หน้า not-found เนื้อหาเดียวกันทุกกรณี (ไม่ยืนยันว่ากลุ่มมีอยู่ · ดู groups/_lib/load.ts)
  if (loaded === null) return <NotFound />;
  const { group, upcoming } = loaded;
  // คุกกี้ mm_group เป็น HttpOnly → อ่านได้เฉพาะฝั่งเซิร์ฟเวอร์ · ยิง PUT เฉพาะเมื่อค่าต่างจากกลุ่มนี้ (security R6D L2 · ADR 0009 §5)
  const remembered = parseCurrentGroupCookie(jar.get(CURRENT_GROUP_COOKIE)?.value);
  const solo = group.memberCount <= 1;
  // จำนวนนัดที่กำลังจะถึง (ไม่นับที่ยกเลิก) สำหรับการ์ดนัดของกลุ่ม
  const upcomingCount = upcoming ? upcoming.appointments.filter((a) => a.status !== "cancelled").length : 0;
  // R8: ขั้น 2 = แถวของผู้ดูเองมี busy ใน 30 วัน (ไม่ใช่สมาชิก/ไม่มีค่า → false) · ขั้น 4 = มีนัดที่กำลังจะถึง (กลุ่มคนเดียวไม่โหลด → 0)
  const viewerHasBusy = group.members.find((m) => m.userId === user.id)?.hasUpcomingBusy === true;
  const stepsInput = { memberCount: group.memberCount, viewerHasBusy, upcomingCount };
  // allDone ไม่ขึ้นกับ freeSeen (ขั้น 3 เสร็จเมื่อดูแล้วหรือมีนัดแล้ว) → เซิร์ฟเวอร์ตัดสินปุ่มสร้างนัดได้ · StepBar เติม freeSeen ฝั่ง client เอง
  const steps = computeSteps(stepsInput);
  const invitePath = `/groups/${group.id}/settings#invite`;
  const inviteButton = (tone: "btn-primary" | "btn-secondary") => (
    <Link className={`btn ${tone}`} href={invitePath}>
      <Icon name="user-plus" />
      <span>{t("group.invite")}</span>
    </Link>
  );

  return (
    <>
      <Aurora intensity="soft" />
      {/* R6D G1: เปิดหน้ากลุ่ม = กลุ่มปัจจุบันของเครื่องนี้ (เฉพาะสมาชิกจริง — เซิร์ฟเวอร์ตรวจซ้ำที่ PUT) */}
      {group.myRole !== null && remembered !== group.id ? <RememberGroup gid={group.id} /> : null}
      <header className="topbar">
        <Link className="icon-btn" href="/groups" aria-label={t("group.back")}>
          <Icon name="chevron-left" />
        </Link>
        <span className="title" />
        <Link className="icon-btn" href={`/groups/${group.id}/settings`} aria-label={t("group.settings")}>
          <Icon name="settings" />
        </Link>
      </header>
      <main className="main group-main" id="main">
        <div className="group-head">
          <h1><Name>{group.name}</Name></h1>
          <p className="meta">
            <span>{t("groups.memberCount", { count: group.memberCount })}</span>
            {group.myRole !== null ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{t("group.yourRole", { role: group.myRole })}</span>
              </>
            ) : null /* super admin ที่ไม่ใช่สมาชิก: ไม่แสดงป้ายบทบาท (ไม่ใช่ admin ของกลุ่มนี้) */}
          </p>
        </div>

        <FlashNotice />

        {/* R8: แถบขั้นตอนแทนการ์ด solo เดิม · ซ่อนสำหรับ super admin ที่ไม่ใช่สมาชิก (ไม่มีแถวของตัวเอง ขั้นตอนไม่เกี่ยว) */}
        {group.myRole !== null ? (
          <StepBar
            groupId={group.id}
            userId={user.id}
            input={stepsInput}
            solo={solo}
            planAction={
              solo || steps.allDone ? undefined : (
                <CreateAppointmentButton groupId={group.id} groupName={group.name} memberCount={group.memberCount} tz={group.tz} userId={user.id} className="btn btn-secondary" testId="group-step-create-appt" />
              )
            }
          />
        ) : null}

        {!solo ? (
          <div className="btn-row">
            {/* ปุ่มสร้างนัดมีปุ่มเดียวเสมอ: แถบขั้นตอนยังไม่ครบ → อยู่ในแถวขั้น 4 · ครบแล้ว/ไม่มีแถบ → อยู่ที่นี่ */}
            {group.myRole === null || steps.allDone ? (
              <CreateAppointmentButton groupId={group.id} groupName={group.name} memberCount={group.memberCount} tz={group.tz} userId={user.id} testId="group-create-appt" />
            ) : null}
            {inviteButton("btn-secondary")}
          </div>
        ) : null}

        <section aria-labelledby="mem-h" className="members-section">
          <h2 className="h-section" id="mem-h">
            {t("group.members.title")}
          </h2>
          <MemberList groupId={group.id} members={group.members} viewer={viewerRole(group.myRole)} myId={user.id} />
        </section>

        {!solo ? (
          <section className="cal-links" aria-labelledby="cal-links-h" data-testid="group-cal-links">
            <h2 className="h-section" id="cal-links-h">
              {t("group.calendarLinks.title")}
            </h2>
            <div className="cal-links-grid">
              <Link className="panel cal-link" href={`/groups/${group.id}/appointments`} data-testid="group-link-appointments">
                <Cat pose="pin" size="md" />
                <span>
                  <b>{t("group.calendarLinks.appointments.title")}</b>
                  <span className="muted">{t("group.calendarLinks.appointments.body", { count: upcomingCount })}</span>
                </span>
              </Link>
              <Link className="panel cal-link" href={`/calendar?g=${group.id}&v=free`} data-testid="group-link-free">
                <Cat pose="calendar" size="md" />
                <span>
                  <b>{t("group.calendarLinks.free.title")}</b>
                  <span className="muted">{t("group.calendarLinks.free.body")}</span>
                </span>
              </Link>
              <Link className="panel cal-link" href={`/calendar?g=${group.id}&v=month`} data-testid="group-link-month">
                <Icon name="calendar" />
                <span>
                  <b>{t("group.calendarLinks.month.title")}</b>
                  <span className="muted">{t("group.calendarLinks.month.body")}</span>
                </span>
              </Link>
            </div>
          </section>
        ) : null}
      </main>
    </>
  );
}
