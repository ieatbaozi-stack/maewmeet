// เพดานของกลุ่ม/คำเชิญ — R2_CONTRACT §3 ข้อ 2–3, 5 · ปรับได้ที่นี่ที่เดียว (ทุกด่านอ่านจากค่าเหล่านี้)
import { DAY_MS, HOUR_MS, MINUTE_MS } from './clock';

export const GROUP_LIMITS = {
  /** กลุ่มที่ผู้ใช้หนึ่งคน "สร้าง" ได้ (นับเฉพาะที่ยังไม่ถูกลบ) */
  groupsCreatedPerUser: 10,
  /** สมาชิกต่อกลุ่ม */
  membersPerGroup: 50,
  /** โค้ดเชิญที่ยังใช้ได้พร้อมกันต่อกลุ่ม */
  activeCodesPerGroup: 20,
  /** อายุโค้ดเชิญ/คำเชิญตรง (D6, R2 §3 ข้อ 5) */
  inviteTtlMs: 7 * DAY_MS,
  /** คำเชิญตรงที่ค้าง (active, ยังไม่หมดอายุ, กลุ่มยังอยู่) ต่อผู้รับหนึ่งคน — กันสแปมผู้รับจากหลายผู้ชวน/หลายกลุ่ม */
  pendingDirectInvitesPerInvitee: 20,
  /** GET /api/me/invites คืนสูงสุดกี่รายการ (ใหม่สุดก่อน) */
  myInvitesListMax: 50,
  nameMin: 1,
  nameMax: 40,
} as const;

/**
 * R7 G1 (boss 2026-11-03): กลุ่มใหม่ "ว่างอย่างน้อย" = 4 ชม. — ส่งตอน insert ที่ service → repo (insertGroupIfUnderCap)
 * ไม่ใช่ DB default: schema.ts ยัง `default(120)` เพราะ SQLite เปลี่ยน default ต้อง rebuild ตาราง (ความเสี่ยงแบบ migration 0002)
 * กลุ่มที่มีอยู่ไม่เปลี่ยน · ช่วงเวลาว่างของกลุ่มใหม่ยังเป็น DB default 08:00–22:00 (480–1320)
 */
export const GROUP_DEFAULT_MIN_FREE_MINUTES = 240;

// เพดาน busy / ปฏิทิน — R3_CONTRACT §2 (ค่าเริ่มต้นของ Lead) · lib เวลารับค่าเหล่านี้เป็นพารามิเตอร์ ไม่ฮาร์ดโค้ด
/** busy ต่อผู้ใช้ที่ end_at > now − (BUSY_MAX_BACKDATE_DAYS + 1) วัน = ทุกแถวที่ยังสร้าง/แก้ได้ (รวมที่จบแล้วแต่ยังย้อนลงได้) — R3 H1 */
export const BUSY_MAX_PER_USER = 300;
/** ช่วงเดียวครอบได้ไม่เกินกี่วันปฏิทิน (ทั้งสองแบบ) */
export const BUSY_MAX_SPAN_DAYS = 366;
/** busy แบบมีเวลา ยาวสุดกี่วัน (ความยาวจริง — ADR 0004 §2) */
export const BUSY_MAX_TIMED_DAYS = 62;
/** ลงย้อนหลังได้ไม่เกินกี่วัน */
export const BUSY_MAX_BACKDATE_DAYS = 7;
/** ช่วงวันที่ที่ขอดูได้ต่อคำขอ (ปฏิทินกลุ่ม · รายการของฉันแบบช่วง) — monthGrid() ≤ 42 วัน */
export const CALENDAR_MAX_RANGE_DAYS = 62;
/** ปฏิทินกลุ่ม: แถว busy สูงสุดต่อคำตอบ (เกิน → truncated: true) */
export const CALENDAR_MAX_ITEMS = 5000;
/**
 * R14 B11 (boss 2026-11-11, R14_CONTRACT §9): เพดานแถวที่ใช้ *คำนวณ* วันว่างร่วม (GET availability) และเตือนนัดทับ (appointments check/create/update)
 * เกิน → truncated / status 'unknown' · ไม่ใช่จำนวนที่ส่งให้ client: ปฏิทินกลุ่มที่ส่งรายการยังใช้ CALENDAR_MAX_ITEMS
 * วัด R14: 50 คน × 10 routine ทุกวัน ใน 62 วัน ≈ 31,500 แถว (tests/perf/r14-routine-big-group.test.ts)
 */
export const FREE_TIME_MAX_ITEMS = 32_000;
/** GET /api/me/busy?from&to: แถวสูงสุดต่อคำตอบ (เกิน → truncated: true) */
export const ME_BUSY_RANGE_MAX_ITEMS = 1000;
/** แถว busy ที่จบนานกว่านี้ถูก cron รายวันลบถาวร (วัน) — ต้องมากกว่า BUSY_MAX_BACKDATE_DAYS มาก */
export const BUSY_RETENTION_DAYS = 90;
/** R18 D1 (boss B1 = (ก)): คำเชิญที่จบแล้ว (หมดอายุ/ยกเลิก/รับ/ปฏิเสธ) เก็บกี่วันปฏิทินนับจาก max(expires_at, revoked_at) ก่อน cron ลบถาวร */
export const INVITE_RETENTION_DAYS = 30;
/** R8 F1 §2.2: "ลงวันไม่ว่างแล้ว" = มี busy_block ทับช่วง [ตอนนี้, ตอนนี้ + N วันปฏิทินใน tz ของกลุ่ม) */
export const UPCOMING_BUSY_LOOKAHEAD_DAYS = 30;
/** ความยาวสูงสุดของ title / note (อักขระ = code point) */
export const BUSY_TITLE_MAX = 80;
export const BUSY_NOTE_MAX = 500;
/** v1.1.0 (ADR 0017 §1, §3): เพดานนำเข้าไฟล์ .ics ต่อครั้ง (≤ 100 รายการ) และเพดาน JSON body ของ preview (768 KB สำหรับไฟล์ .ics ≤ 512 KB) */
export const ICS_IMPORT_MAX_BATCH = 100;
export const ICS_IMPORT_PREVIEW_MAX_BODY_BYTES = 768 * 1024;
/**
 * R6F (ADR 0010 §8 · main ตัดสิน 2026-11-02): limiter เขียน busy ต่อผู้ใช้ — fixed window ผ่าน rate_limit_bucket · เกิน → RATE_LIMITED + Retry-After
 * create นับต่อคำขอ (ทุก kind — ชุดรายวัน 62 แถวก็นับ 1) · delete นับต่อคำขอ (ทั้ง scope=one และ series)
 * R15b §4: update (PATCH /api/me/busy/:id) นับต่อคำขอหลังด่านบัญชี ก่อนหาแถว — 404 (ของคนอื่น/ไม่มี) ก็นับ เหมือน delete
 */
export const BUSY_WRITE_RATE_LIMITS = {
  create: { prefix: 'busy:create', limit: 30, windowMs: 10 * MINUTE_MS },
  update: { prefix: 'busy:update', limit: 60, windowMs: 10 * MINUTE_MS },
  delete: { prefix: 'busy:delete', limit: 60, windowMs: 10 * MINUTE_MS },
} as const;

// ───────── busy routine — R14_CONTRACT §1.2 (boss ตัดสิน B3, B7 · 2026-11-11) · ADR 0012 §4, §6 ─────────
/** routine ที่ยังไม่จบ (end_date >= วันนี้) ต่อคน — B7 · เกิน → LIMIT_REACHED { limit: 'routines', max } */
export const BUSY_ROUTINE_MAX_ACTIVE = 10;
/**
 * M1 (security R14a · R14_CONTRACT §10): เพดานแข็งของ routine ที่ยังไม่จบต่อคน — ใช้กับทุกทางที่เพิ่มชุด รวมการแยกชุด (B12 ยกเว้นเฉพาะ 10)
 * ตรวจในคำสั่ง INSERT เดียวกัน · เกิน → LIMIT_REACHED { limit: 'routines', max: 20 }
 */
export const BUSY_ROUTINE_HARD_MAX_ACTIVE = 20;
/** แถวของ routine ในอนาคต (routine_id IS NOT NULL AND end_at > now) ต่อคน — §1.2 · เกิน → LIMIT_REACHED { limit: 'routineRows', max } */
export const BUSY_ROUTINE_MAX_FUTURE_ROWS = 1500;
/** ช่วงต่อ routine — B3 · เกิน → LIMIT_REACHED { limit: 'routineSpan', max, rangeKind } */
export const BUSY_ROUTINE_MAX_WEEKS = 26;
export const BUSY_ROUTINE_MAX_MONTHS = 6;
/** end_date ≤ วันนี้ + N เดือน — B3 · เกิน → LIMIT_REACHED { limit: 'routineAhead', max } */
export const BUSY_ROUTINE_MAX_AHEAD_MONTHS = 12;
/** GET /api/me/busy-routines: ชุดที่ยังไม่จบคืนครบทุกชุด (≤ BUSY_ROUTINE_HARD_MAX_ACTIVE) · ชุดที่จบแล้วคืนสูงสุดเท่านี้ (ใหม่สุดก่อน) — cron ลบเมื่อจบเกิน 93 วัน */
export const BUSY_ROUTINE_LIST_MAX = 50;
/**
 * R14 (platform เสนอ — ADR 0012 §6 ข้อ 9): limiter ของ routine แยกจาก busy เดี่ยว — นับต่อคำขอ (ไม่ใช่ต่อแถว) รวม POST/PATCH/DELETE /api/me/busy-routines
 * 20 คำขอ/10 นาที/ผู้ใช้ → เขียนได้สูงสุด ~20 × 184 แถว · แก้/ลบวันเดียว (/api/me/busy/:id) ใช้ BUSY_WRITE_RATE_LIMITS เดิม
 */
export const BUSY_ROUTINE_RATE_LIMIT = { prefix: 'busy:routine', limit: 20, windowMs: 10 * MINUTE_MS } as const;
/** R15 §1.1 (ADR 0012 §13): เว้น/คืนวันของ routine ต่อคำขอ (add ∪ remove หลังตัดซ้ำ) · เกิน → LIMIT_REACHED { limit: 'skipDays', max } (status 400) */
export const BUSY_ROUTINE_SKIP_MAX_DAYS = 31;
/** ขนาดอาร์เรย์ add/remove ที่ zod รับก่อนตัดซ้ำ (กันคำขอใหญ่ — เกินนี้ = VALIDATION TOO_LARGE ที่ route) */
export const BUSY_ROUTINE_SKIP_MAX_ITEMS = 64;

/** ชนิดเพดานที่ใส่ใน params ของ LIMIT_REACHED (UX แปลตามนี้) */
export type LimitKind =
  | 'groups'
  | 'members'
  | 'codes'
  | 'pendingInvites'
  | 'busyCount'
  | 'busySpan'
  | 'busyBackdate'
  | 'appointments'
  | 'appointmentsPerDay'
  | 'appointmentSpan'
  | 'routines'
  | 'routineRows'
  | 'routineSpan'
  | 'routineAhead'
  | 'skipDays';

// ───────── นัด / แจ้งเตือน / สถานที่ — R4B_CONTRACT §2 ─────────
export const APPOINTMENT_TITLE_MAX = 80;
export const APPOINTMENT_DESCRIPTION_MAX = 1000;
export const APPOINTMENT_PLACE_NAME_MAX = 120;
export const APPOINTMENT_MAP_URL_MAX = 500;
/** นัดที่ยัง active และยังไม่จบ (end_at > now) ต่อกลุ่ม — ยกเลิกแล้วไม่นับ (R4B-1/R4B-5) */
export const APPOINTMENT_MAX_ACTIVE_PER_GROUP = 100;
/** สร้าง/ย้ายเวลานัดให้เริ่มย้อนหลังได้ไม่เกินนี้ (กันกดพลาด) */
export const APPOINTMENT_MAX_BACKDATE_MS = 60 * 60 * 1000;
/** ความยาวนัดสูงสุด (วัน) — เท่ากับ busy แบบมีเวลา (ADR 0004 §2) */
export const APPOINTMENT_MAX_SPAN_DAYS = BUSY_MAX_TIMED_DAYS;
export const APPOINTMENT_LIST_DEFAULT = 20;
export const APPOINTMENT_LIST_MAX = 50;
/** R6D (ADR 0009 §3): myConflicts ในรายละเอียดนัด — สูงสุด 5 รายการ (+ myConflictsTruncated) */
export const APPOINTMENT_MY_CONFLICTS_MAX = 5;
/** R6D: เพดานคำมั่นของฉันที่โหลดเพื่อคำนวณ myConflict ของการ์ดในรายการ (1 query ต่อหน้า) */
export const APPOINTMENT_LIST_CONFLICT_SCAN_MAX = 500;
export const NOTIFICATION_LIST_DEFAULT = 20;
export const NOTIFICATION_LIST_MAX = 50;
/** POST /api/me/notifications/read {ids} — จำนวน id สูงสุดต่อคำขอ */
export const NOTIFICATION_READ_IDS_MAX = 100;

/** นัดที่ "สร้าง" ในกลุ่มภายใน 24 ชม.ล่าสุด (rolling) — นับรวมนัดที่ยกเลิกแล้ว กันวน create/cancel · เกิน → LIMIT_REACHED { limit: 'appointmentsPerDay', max } (R4B SEC M1) */
export const APPOINTMENT_MAX_CREATED_PER_GROUP_PER_DAY = 30;
/** แจ้งเตือนที่ยังไม่อ่านต่อผู้ใช้ต่อกลุ่มต่อชนิด (ชนิดที่มีเพดาน: UnreadCappedKind) — ครบแล้วไม่เขียนเพิ่ม (coalesce; ผู้ใช้เห็น 20+ อยู่แล้ว) · นับเฉพาะที่เห็นได้ */
export const APPOINTMENT_NOTIFY_UNREAD_PER_GROUP_MAX = 20;
/** limiter เขียนต่อผู้ใช้ (ทุกกลุ่มรวมกัน) — fixed window ผ่าน rate_limit_bucket · เกิน → RATE_LIMITED + Retry-After */
export const APPOINTMENT_WRITE_RATE_LIMITS = {
  createShort: { prefix: 'appt:create:s', limit: 10, windowMs: 10 * MINUTE_MS },
  createDay: { prefix: 'appt:create:d', limit: 30, windowMs: DAY_MS },
  update: { prefix: 'appt:update', limit: 60, windowMs: 10 * MINUTE_MS },
  cancel: { prefix: 'appt:cancel', limit: 60, windowMs: 10 * MINUTE_MS },
  rsvp: { prefix: 'appt:rsvp', limit: 120, windowMs: 10 * MINUTE_MS },
} as const;

// ───────── R18 §S แชร์นัดให้คนนอกกลุ่ม (ADR 0016 §6) — ค่า rate limit อยู่ที่ SHARE_RATE_LIMITS (src/lib/auth/throttle.ts) ─────────
/** แขก (ที่มีผล: removed_at IS NULL) ต่อนัด — ตรวจในคำสั่ง INSERT เดียวกับการเพิ่ม (S5) · เต็ม → 409 SHARE_FULL { max } */
export const APPOINTMENT_GUESTS_MAX = 10;
/** ลิงก์ชวนที่สิ้นสุดแล้วเก็บกี่วันก่อนลบถาวร — ค่าเดียวกับคำเชิญ (D1/B1 · ADR 0016 §7.5) */
export const SHARE_LINK_RETENTION_DAYS = INVITE_RETENTION_DAYS;

// ───────── บัญชีของฉัน / หน้า super admin — R5_CONTRACT §2 ─────────
/** limiter ต่อผู้ใช้ (fixed window ผ่าน rate_limit_bucket) · เกิน → RATE_LIMITED + Retry-After */
export const ACCOUNT_RATE_LIMITS = {
  /** PATCH /api/me — เปลี่ยนชื่อที่แสดง 10 ครั้ง/วัน/ผู้ใช้ (นับเฉพาะที่เปลี่ยนจริง) */
  rename: { prefix: 'me:rename', limit: 10, windowMs: DAY_MS },
} as const;

// ───────── หน้าตาของฉันในกลุ่ม — R6C_CONTRACT §2 ─────────
/** PATCH /api/groups/:gid/members/me/appearance — 60 ครั้ง/10 นาที/ผู้ใช้ (ทุกกลุ่มรวมกัน) · เกิน → RATE_LIMITED + Retry-After */
export const MEMBER_APPEARANCE_RATE_LIMIT = { prefix: 'member:appearance', limit: 60, windowMs: 10 * MINUTE_MS } as const;

// ───────── R15b §4 — limiter กลุ่มที่ขาด (security R11 Info 7 · R15a Info 3) ─────────
/**
 * เข้า/ออกกลุ่ม (ถังเดียวกัน ทุกกลุ่มรวมกัน) — 30 ครั้ง/ชม./ผู้ใช้ · เกิน → RATE_LIMITED + Retry-After
 * ออก: นับทุกคำขอหลังด่านสิทธิ์ (คนนอกกลุ่มไม่กินโควตา) · ใช้โค้ด: นับเฉพาะครั้งที่ "เข้ากลุ่มได้จริง" (เป็นสมาชิกอยู่แล้ว/โค้ดผิด/กลุ่มเต็ม คืนช่อง — โค้ดผิดนับในถัง redeem เดิม)
 */
export const GROUP_MEMBERSHIP_RATE_LIMIT = { prefix: 'group:membership', limit: 30, windowMs: HOUR_MS } as const;
/** PUT /api/groups/:gid/icon — 30 ครั้ง/10 นาที/ผู้ใช้ (ทุกกลุ่มรวมกัน) · นับเฉพาะครั้งที่ค่าเปลี่ยน (ค่าเท่าเดิมไม่เขียนอะไร) */
export const GROUP_ICON_RATE_LIMIT = { prefix: 'group:icon', limit: 30, windowMs: 10 * MINUTE_MS } as const;

// ───────── R16 §1 — limiter ที่ขาด (security R15b Info 5 · PROGRESS "เหลือ") ─────────
/**
 * H1: PATCH /api/groups/:gid (ชื่อ/หน้าต่างวันว่าง) — 30 ครั้ง/10 นาที/ผู้ใช้ (ทุกกลุ่มรวมกัน) · เกิน → RATE_LIMITED + Retry-After
 * นับทุกคำขอหลังด่านบัญชี ก่อนตัดสินด่านกลุ่ม — 404 (คนนอก/ไม่มีกลุ่ม/ลบแล้ว) และ 403 (member) ก็นับ (แบบ PATCH busy ของ R15b)
 */
export const GROUP_SETTINGS_RATE_LIMIT = { prefix: 'group:settings', limit: 30, windowMs: 10 * MINUTE_MS } as const;
/** H2: POST /api/prefs ตอนล็อกอินอยู่ — 60 ครั้ง/10 นาที/ผู้ใช้ · ไม่ได้ล็อกอิน (หน้า login/signup) ไม่นับ — ไม่มีตัวตนให้ผูก และไม่เขียน DB */
export const PREFS_RATE_LIMIT = { prefix: 'prefs:update', limit: 60, windowMs: 10 * MINUTE_MS } as const;
/**
 * H3 (boss B1 2026-11-18): GET API ที่ต้องล็อกอิน — 600 คำขอ/10 นาที/ผู้ใช้ รวมทุก route (กันสคริปต์ยิงรัว · การใช้ปกติต่ำกว่านี้มาก)
 * ไม่นับ: cron / health (auth ไม่ใช่ actor) · action สาธารณะ (เช่น pin-reset status) · anonymous · เมธอดอื่น (มีถังของตัวเอง) · webhook LINE (POST)
 */
export const API_READ_RATE_LIMIT = { prefix: 'api:read', limit: 600, windowMs: 10 * MINUTE_MS } as const;

// ───────── กลุ่มปัจจุบัน (คุกกี้ mm_group) — R6D G1 · ADR 0009 §5 ─────────
/** PUT /api/me/current-group — 120 ครั้ง/10 นาที/ผู้ใช้ (เรียกเมื่อเปิดหน้ากลุ่ม/เปลี่ยนกลุ่ม) · เกิน → RATE_LIMITED + Retry-After */
export const CURRENT_GROUP_RATE_LIMIT = { prefix: 'me:current-group', limit: 120, windowMs: 10 * MINUTE_MS } as const;

export const ADMIN_RATE_LIMITS = {
  /** ทุก endpoint admin ที่เขียน (suspend / unsuspend / unlock) — 60 ครั้ง/10 นาที/ผู้ใช้ */
  write: { prefix: 'admin:write', limit: 60, windowMs: 10 * MINUTE_MS },
} as const;

/** หน้าละกี่แถวของรายการผู้ใช้/กลุ่มในหน้า admin */
export const ADMIN_PAGE_SIZE = 30;
/** ความยาวสูงสุดของคำค้น q (code point หลัง NFKC + trim) */
export const ADMIN_QUERY_MAX = 40;
/** audit log: ดีฟอลต์/สูงสุดต่อหน้า */
export const AUDIT_LIST_DEFAULT = 50;
export const AUDIT_LIST_MAX = 100;
/** การเปิดดู audit เขียน `admin.audit.view` ไม่เกิน 1 แถว/ช่วงนี้/ผู้ใช้ (กัน audit บวมจากการรีเฟรช) */
export const AUDIT_VIEW_LOG_INTERVAL_MS = 10 * MINUTE_MS;

// ───────── เตือนก่อนนัด / LINE — R10_CONTRACT §1, §2 · ADR 0011 §4 ─────────
export const REMINDER_CRON = {
  /** นัดที่ตรวจต่อรอบ (เรียงเริ่มเร็วสุดก่อน · query ตัดนัดที่ทำครบแล้วออกก่อน LIMIT) */
  scanMax: 500,
  /** จำนวนคู่ (นัด, ชนิด) ที่ถึงกำหนดและเขียนต่อรอบ ที่เหลือไปรอบถัดไป */
  maxClaimsPerRun: 40,
  /** เวลาทำงานสูงสุดต่อรอบ (ms) — ต่ำกว่า timeout 30 วินาทีของ fallback cron-job.org (ADR 0011 §4) */
  budgetMs: 20_000,
} as const;

export const LINE_DISPATCH = {
  perRun: 40,
  /** ADR 0007 §2: attempts สูงสุด 5 · backoff 2^attempts นาที */
  maxAttempts: 5,
  timeoutMs: 8_000,
  /** ส่งทันทีหลังยกเลิกนัด (R11 §2 — ทำงานหลังตอบ API แล้ว) · เกินเวลา = เหลือให้ cron */
  afterResponseBudgetMs: 20_000,
} as const;

/** เพดานกันโควตา LINE หมด (R10 §1.4 · Security M1) — นับจากแถว outbox ตอนจองส่ง · เกิน = ไม่ push กระดิ่งปกติ */
export const LINE_SEND_CAPS = {
  /** นัด + ชนิด + ผู้รับเดียวกัน */
  perAppointmentKindUser: 2,
  /** ผู้รับหนึ่งคน */
  perUser: 6,
  windowMs: DAY_MS,
  /**
   * R15b B6: เพดานรวมทั้ง OA ต่อเดือนปฏิทิน (Asia/Bangkok) = โควตาฟรีของ LINE OA · นับในคำสั่งจองแถวเดียวกัน (ไม่มี check-then-act)
   * เกิน = แถวนั้น dead รหัส LINE_OA_CAP ไม่ push · กระดิ่งเขียนไปแล้วไม่กระทบ
   */
  oaPerMonth: 300,
} as const;

export const LINE_LINK_CODE_TTL_MS = 10 * MINUTE_MS;
export const LINE_WEBHOOK_MAX_BODY_BYTES = 256 * 1024;
export const LINE_WEBHOOK_MAX_EVENTS = 20;

export const LINE_LINK_RATE_LIMITS = {
  /** POST /api/me/line ต่อผู้ใช้ */
  create: { prefix: 'line:code:create', limit: 10, windowMs: 60 * MINUTE_MS },
  /** ข้อความรูปโค้ดใน webhook ต่อบัญชี LINE (คีย์เป็น HMAC ของ LINE user id) */
  attempt: { prefix: 'line:code:try', limit: 10, windowMs: 10 * MINUTE_MS },
} as const;

// ───────── Web Push (WEB_PUSH_CONTRACT · ADR 0018 §4–§7) ─────────
/** เครื่องที่ลงทะเบียนได้ต่อผู้ใช้ — เกิน = ลบแถวที่ last_seen_at เก่าสุด (ADR 0018 §4) */
export const PUSH_MAX_DEVICES_PER_USER = 10;

/**
 * ADR 0018 §5 · ตาราง retry เดียวกับ ADR 0007 (attempts ≤ 5 · backoff 2^attempts นาที)
 * timeout ต่อคำขอ 10 วินาที · perRun = เพดานแถวต่อรอบ · cron ใช้งบเวลาเดียวกับ REMINDER_CRON.budgetMs (ตัดก่อนแถวถัดไป — เหลือไปรอบหน้า)
 */
export const PUSH_DISPATCH = {
  perRun: 60,
  maxAttempts: 5,
  timeoutMs: 10_000,
  /** ส่งหลังตอบ API (after()) · เกินเวลา = เหลือให้ cron */
  afterResponseBudgetMs: 20_000,
  /** ล้มติดกันถึงเท่านี้ → cron รายวันลบ subscription (ADR 0018 §5) */
  deleteAfterFailures: 10,
  /** ADR 0018 §5: ไม่เกิน 4096 หลังเข้ารหัส (aes128gcm overhead 103 ไบต์) */
  maxPayloadBytes: 3993,
  /** TTL ของชนิดที่ไม่ใช่เตือนนัด (วินาที) */
  defaultTtlSec: 86_400,
  /** เตือน 1 ชม. ไม่เกินนี้ (วินาที) */
  reminder1hMaxTtlSec: 3_600,
  /** VAPID JWT: อายุ 12 ชม. · ใช้ซ้ำจนเหลือ < 1 ชม. แล้วค่อยสร้างใหม่ (Apple: ไม่สร้างถี่กว่าชั่วโมงละครั้ง · exp ≤ 24 ชม.) */
  jwtTtlSec: 12 * 3_600,
  jwtRenewBeforeSec: 3_600,
} as const;

/** ADR 0018 §7: rate limit ต่อผู้ใช้ (takeSlots · rate_limit_bucket) */
export const PUSH_RATE_LIMITS = {
  /** PUT /api/me/push/subscription + DELETE /api/me/push/subscription/:id + PATCH /api/me/push */
  write: { prefix: 'push:write:u', limit: 20, windowMs: 10 * MINUTE_MS },
  /** POST /api/me/push/test */
  test: { prefix: 'push:test:u', limit: 3, windowMs: 10 * MINUTE_MS },
} as const;
