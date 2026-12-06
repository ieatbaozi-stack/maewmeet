import { getTranslations } from "next-intl/server";
import { Loader } from "./Loader";

/** loading.tsx ทั้งหน้า (L2): แมวกลางจอ · ข้อความมีเฉพาะ screen reader (states.loaderLabel) */
export async function LoadingState() {
  const t = await getTranslations("states");
  return <Loader size="page" fill label={t("loaderLabel")} testId="page-loading" />;
}
