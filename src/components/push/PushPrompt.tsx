"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import "./push.css";
import { readDismissed as readIntroDismissed, subscribeIntro } from "@/components/home/intro-flag";
import { usePush } from "./PushProvider";
import { dismissPrompt, readPromptDismissed, subscribePromptFlag } from "./push-client";
import { shouldShowPrompt } from "./push-model";

const subscribe = (cb: () => void): (() => void) => {
  const a = subscribePromptFlag(cb);
  const b = subscribeIntro(cb);
  return () => {
    a();
    b();
  };
};

/**
 * D4 แถบชวนเปิดแจ้งเตือนในหน้าหลัก (WEB_PUSH_UI §2) — เฉพาะเปิดจากไอคอนหน้าจอโฮม + รองรับ + ยังไม่เปิด + ยังไม่เคยปิด
 * อยู่ในกระแสเนื้อหา (ไม่ fixed ไม่บังแถบล่าง) · รอให้การ์ดแนะนำปิดก่อน (ไม่ซ้อนกัน) · "ไม่ต้อง" = จำถาวรบนเครื่อง ไม่ถามอีก
 * hydrate: ฝั่งเซิร์ฟเวอร์ = ไม่เรนเดอร์ แล้วตัดสินหลัง mount
 */
export function PushPrompt() {
  const t = useTranslations("pushPrompt");
  const tc = useTranslations("pushCard");
  const p = usePush();
  const hidden = useSyncExternalStore(subscribe, () => readPromptDismissed() || !readIntroDismissed(), () => true);
  const show = shouldShowPrompt({ available: p.view !== "unavailable", standalone: p.standalone, support: p.support ?? "unsupported", view: p.view, dismissed: hidden });
  if (!show) return null;

  function dismiss() {
    dismissPrompt();
    // แถบหายไปพร้อมปุ่มที่โฟกัสอยู่ → ย้ายโฟกัสไปหัวหน้า (เหมือนการ์ดแนะนำ)
    const h = document.querySelector<HTMLElement>("main h1");
    if (h) {
      h.tabIndex = -1;
      h.focus();
    }
  }

  const enabling = p.view === "enabling";
  return (
    <section className="push-prompt" role="region" aria-label={t("aria")} data-testid="push-prompt">
      <p className="push-prompt-text">{t("text")}</p>
      <div className="push-prompt-actions">
        <button type="button" className="btn btn-primary" disabled={enabling} aria-busy={enabling} onClick={() => void p.enable()} data-testid="push-prompt-enable">
          {enabling ? tc("enabling") : t("enable")}
        </button>
        <button type="button" className="btn btn-secondary" aria-label={t("dismissAria")} onClick={dismiss} data-testid="push-prompt-dismiss">
          {t("dismiss")}
        </button>
      </div>
      {p.error ? (
        <p className="form-error" role="alert">
          {tc(`error.${p.error}`)}
        </p>
      ) : null}
    </section>
  );
}
