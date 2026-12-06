import { Cat } from "@/components/brand";

export interface LoaderProps {
  /** page = ทั้งหน้า (แมว md กลางจอ) · inline = โหลดเฉพาะส่วน (แมว sm กลางพื้นที่ที่รอ) · field = แทนช่องกรอก 1 ช่อง (แมว sm สูงเท่า --tap-lg) */
  size?: "page" | "inline" | "field";
  /** ข้อความสำหรับ screen reader เท่านั้น (แปลแล้ว) — ไม่แสดงบนจอ */
  label: string;
  /** คงชื่อ testid เดิมของแต่ละจุด (เช่น cal-loading) ให้ e2e หาเจอ */
  testId?: string;
  /** เต็มพื้นที่เนื้อหาที่เหลือ (ใต้แถบแท็บ) → แมวอยู่กลางจริงๆ — ใช้เฉพาะ loading.tsx ที่ไม่มี TopBar */
  fill?: boolean;
}

/**
 * สถานะโหลดแบบแมว (Perf/UX L2–L4 · สเปก docs/design/PERF_UX_LOADER.md §6) — ไม่มีกล่อง/ข้อความที่มองเห็น/เส้น progress
 * ดีเลย์ ~200 ms (--loader-delay) เป็น CSS ล้วน (.mm-loader เริ่ม opacity 0) จึงใช้ใน loading.tsx (Server Component) ได้ ·
 * เนื้อหามาเร็วกว่านั้น = ไม่เห็นแมวเลย · ไม่ส่ง title ให้ Cat (ต้อง aria-hidden — selector แอนิเมชันผูกกับโครงท่า sit)
 */
export function Loader({ size = "inline", label, testId, fill = false }: LoaderProps) {
  return (
    <div className={fill ? "mm-loader mm-loader-fill" : "mm-loader"} data-size={size} role="status" data-testid={testId}>
      <Cat pose="sit" size={size === "page" ? "md" : "sm"} />
      <span className="sr-only">{label}</span>
    </div>
  );
}
