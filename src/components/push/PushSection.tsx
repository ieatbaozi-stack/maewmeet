"use client";

import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import "./push.css";
import { callApiRaw } from "@/components/account/api";
import { Icon, type IconName } from "@/components/icons/Icon";
import { BusyButton } from "@/components/shell/BusyButton";
import { format, type CalendarLocale } from "@/lib/calendar";
import { usePush } from "./PushProvider";
import { showDevicesTitle, sortDevices, type PushDevice } from "./push-model";

type Tone = "on" | "off" | "warn";
const BADGE: Record<"on" | "off" | "blocked" | "unsupported", { tone: Tone; icon: IconName }> = {
  on: { tone: "on", icon: "circle-check" },
  off: { tone: "off", icon: "circle-dashed" },
  blocked: { tone: "warn", icon: "ban" },
  unsupported: { tone: "warn", icon: "triangle-alert" },
};

const sentCount = (data: unknown): number =>
  typeof data === "object" && data !== null && typeof (data as { sent?: unknown }).sent === "number" ? (data as { sent: number }).sent : 0;

/**
 * "แจ้งเตือนบนเครื่องนี้" ใน แท็บ ฉัน (WEB_PUSH_UI §1 · ADR 0018 §2) — ต่อจากส่วน LINE
 * ไม่มี env VAPID = ไม่เรนเดอร์อะไรเลย · สถานะทั้งหมดมาจาก PushProvider (ใช้ร่วมกับแถบชวนหน้าหลัก)
 * สิทธิ์ตรวจที่ API ทุกตัว (ซ่อนปุ่มไม่นับ) · ข้อความจาก messages (pushCard.*)
 */
export function PushSection() {
  const t = useTranslations("pushCard");
  const locale = useLocale() as CalendarLocale;
  const id = useId();
  const p = usePush();
  const [testing, setTesting] = useState(false);
  const [note, setNote] = useState<null | "testSent" | "removed">(null);
  const [localError, setLocalError] = useState<null | "generic">(null);
  const [removing, setRemoving] = useState<string | null>(null);

  if (p.view === "unavailable") return null;

  const { view, server } = p;
  const errorKey = localError ?? p.error;
  const devices = server ? sortDevices(server.devices) : [];
  const hidden = server?.preview === "hidden";

  async function sendTest() {
    if (testing) return;
    setTesting(true);
    setNote(null);
    setLocalError(null);
    let res = await callApiRaw<unknown>("/api/me/push/test", { method: "POST", body: {} });
    // 404 = เซิร์ฟเวอร์ยังไม่รู้จักเครื่องนี้ → ลงทะเบียนซ้ำแล้วลองอีกครั้งเดียว
    if (!res.ok && res.kind === "api" && res.status === 404 && (await p.reregister())) {
      res = await callApiRaw<unknown>("/api/me/push/test", { method: "POST", body: {} });
    }
    setTesting(false);
    if (res.ok && sentCount(res.data) > 0) setNote("testSent");
    else setLocalError("generic");
  }

  async function togglePreview() {
    if (!server) return;
    const next = hidden ? "full" : "hidden";
    setLocalError(null);
    p.patchServer((s) => ({ ...s, preview: next })); // บันทึกทันที (optimistic) · ล้ม = ย้อนกลับ
    const res = await callApiRaw<unknown>("/api/me/push", { method: "PATCH", body: { preview: next } });
    if (!res.ok) {
      p.patchServer((s) => ({ ...s, preview: hidden ? "hidden" : "full" }));
      setLocalError("generic");
    }
  }

  async function removeDevice(d: PushDevice) {
    if (removing) return;
    setRemoving(d.id);
    setNote(null);
    setLocalError(null);
    let ok: boolean;
    if (d.isThisSession) {
      ok = await p.disable();
    } else {
      const res = await callApiRaw<unknown>(`/api/me/push/subscription/${encodeURIComponent(d.id)}`, { method: "DELETE", body: {} });
      ok = res.ok || (res.kind === "api" && res.status === 404);
      await p.reload();
    }
    setRemoving(null);
    if (ok) setNote("removed");
    else setLocalError("generic");
  }

  const badge = view === "on" || view === "off" || view === "blocked" || view === "unsupported" ? view : view === "enabling" ? "off" : null;

  return (
    <section className="settings push-card" aria-labelledby={`${id}-h`} aria-busy={view === "checking" || view === "enabling"} data-testid="me-push" data-state={view}>
      <h2 className="h-section" id={`${id}-h`}>
        {t("title")}
      </h2>
      <p className="field-hint push-lead">{t("lead")}</p>

      {badge ? (
        <p className="push-status">
          <span className="push-status-label">{t("status.label")}</span>
          <span className="push-badge" data-tone={BADGE[badge].tone} data-testid="me-push-status">
            <Icon name={BADGE[badge].icon} size="sm" />
            <span>{t(`status.${badge}`)}</span>
          </span>
        </p>
      ) : null}

      {view === "ios-install" ? (
        <div className="push-box" data-testid="me-push-install">
          <h3>{t("install.title")}</h3>
          <p>{t("install.lead")}</p>
          <ol className="push-steps">
            {(["step1", "step2", "step3", "step4"] as const).map((s) => (
              <li key={s}>{t(`install.${s}`)}</li>
            ))}
          </ol>
        </div>
      ) : null}

      {view === "unsupported" ? (
        <div className="push-box" data-testid="me-push-unsupported">
          <h3>{t("unsupported.title")}</h3>
          <p>{t("unsupported.body")}</p>
        </div>
      ) : null}

      {view === "blocked" ? (
        <div className="push-box" data-testid="me-push-blocked">
          <h3>{t("blocked.title")}</h3>
          <p>{t("blocked.body")}</p>
          <p className="push-box-line">{t("blocked.ios")}</p>
          <p className="push-box-line">{t("blocked.android")}</p>
        </div>
      ) : null}

      {view === "off" || view === "enabling" ? (
        <BusyButton
          type="button"
          className="btn btn-primary btn-block"
          busy={view === "enabling"}
          busyLabel={t("enabling")}
          idleLabel={t("enable")}
          data-testid="me-push-enable"
          onClick={() => void p.enable()}
        />
      ) : null}

      {view === "on" ? (
        <>
          {server ? (
            <div className="switch-row push-preview">
              <div className="tx">
                <b id={`${id}-pv`}>{t("preview.title")}</b>
                <span id={`${id}-pvh`}>{t("preview.hint")}</span>
              </div>
              <button type="button" className="switch" role="switch" aria-checked={hidden} aria-labelledby={`${id}-pv`} aria-describedby={`${id}-pvh`} data-testid="me-push-preview" onClick={() => void togglePreview()} />
            </div>
          ) : null}
          <p className="field-hint">{t("overlap")}</p>
          <BusyButton
            type="button"
            className="btn btn-secondary btn-block"
            busy={testing}
            busyLabel={t("testing")}
            idleLabel={t("test")}
            disabled={p.disabling}
            data-testid="me-push-test"
            onClick={() => void sendTest()}
          />
          <BusyButton
            type="button"
            className="btn btn-secondary btn-block"
            busy={p.disabling}
            busyLabel={t("disabling")}
            idleLabel={t("disable")}
            disabled={testing}
            data-testid="me-push-disable"
            onClick={() => void p.disable()}
          />
        </>
      ) : null}

      {errorKey ? (
        <p className="form-error" role="alert" data-testid="me-push-error">
          {t(`error.${errorKey}`)}
        </p>
      ) : null}
      <p className="push-note" role="status" data-testid="me-push-note">
        {note ? t(note === "removed" ? "devices.removed" : "testSent") : null}
      </p>

      {(view === "on" || view === "off") && devices.length > 0 ? (
        <div className="push-devices" data-testid="me-push-devices">
          {showDevicesTitle(devices.length) ? <h3 className="push-devices-title">{t("devices.title")}</h3> : null}
          <ul>
            {devices.map((d) => {
              const date = format(d.createdAt, { locale, style: "date-medium" });
              return (
                <li className="push-device" key={d.id} data-testid="me-push-device" data-this={d.isThisSession}>
                  <span className="push-device-main">
                    <span className="push-device-name">
                      {d.isThisSession ? <b>{t("devices.thisDevice")}</b> : <span>{t("devices.otherDevice")}</span>}
                    </span>
                    <span className="push-device-added">{t("devices.added", { date })}</span>
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary push-remove"
                    aria-label={t("devices.removeAria", { date })}
                    disabled={removing !== null || p.disabling}
                    data-testid="me-push-device-remove"
                    onClick={() => void removeDevice(d)}
                  >
                    {t("devices.remove")}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {view === "on" ? <p className="field-hint">{t("signOutNote")}</p> : null}
    </section>
  );
}
