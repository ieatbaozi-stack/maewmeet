/**
 * UA ของ WebKit (Safari ทุกแพลตฟอร์ม + เบราว์เซอร์ทุกตัวบน iOS/iPadOS ซึ่งใช้ WebKit) — ใช้เลือกวิธีทำ fade สลับหน้า (F1)
 * เหตุผล: React <ViewTransition> ทำให้ WebKit ของ Playwright (27.2 / playwright-webkit v2370) หน้าเว็บ crash ทุกครั้งที่สลับหน้า (ยืนยันด้วย control ที่ปิด startViewTransition แล้วไม่ crash)
 * ยังไม่ได้ทดสอบบน Safari/iOS จริง — ถ้าทดสอบแล้วใช้ได้ ให้แก้ฟังก์ชันนี้คืน false เพื่อเปิด crossfade ให้ iPhone
 */
export function isWebKitUA(ua: string | null | undefined): boolean {
  if (!ua) return false;
  if (/iPhone|iPad|iPod/.test(ua)) return true; // เบราว์เซอร์ทุกตัวบน iOS = WebKit (CriOS/FxiOS/EdgiOS ฯลฯ)
  return /Safari\//.test(ua) && !/Chrome\/|Chromium\/|Edg\/|OPR\/|Android|Firefox\//.test(ua);
}
