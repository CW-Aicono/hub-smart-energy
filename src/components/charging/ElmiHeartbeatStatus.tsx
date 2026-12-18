import { useEffect, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { HEARTBEAT_FEEDBACK_OFFLINE_MS } from "../../../supabase/functions/_shared/elmiAio";

interface Props {
  storage: { heartbeat_enabled?: boolean; heartbeat_last_error?: string | null; heartbeat_last_sent_at?: string | null; heartbeat_ack_seen_at?: string | null };
  seenAt?: string | null;
}

/** Sending is transport evidence; 1052 is separately polled station evidence. */
export default function ElmiHeartbeatStatus({ storage, seenAt }: Props) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  const dates = [seenAt, storage.heartbeat_ack_seen_at].map((v) => v ? Date.parse(v) : NaN).filter((v) => Number.isFinite(v) && v <= now);
  const last = dates.length ? Math.max(...dates) : null;
  const seconds = last === null ? null : Math.max(0, Math.floor((now - last) / 1000));
  const offline = last === null || now - last > HEARTBEAT_FEEDBACK_OFFLINE_MS;
  const when = (v: string) => new Date(v).toLocaleString("de-DE", { timeZone: "Europe/Berlin" });
  return <div className="space-y-1 text-xs">
    <p className={storage.heartbeat_last_error ? "text-destructive" : "text-muted-foreground"}>
      <span className="font-medium">{t("elmiCtl.hbSent")}: </span>
      {storage.heartbeat_last_error ? t("cpLive.heartbeatError") : !storage.heartbeat_enabled ? t("elmiCtl.hbStateOff")
        : storage.heartbeat_last_sent_at ? when(storage.heartbeat_last_sent_at) : t("elmiCtl.hbNoSend")}
    </p>
    <p className={offline && storage.heartbeat_enabled ? "text-destructive" : "text-muted-foreground"}>
      <span className="font-medium">{t("elmiCtl.hbFeedback")}: </span>
      {seconds === null ? t("elmiCtl.hbNoFeedback") : `${Math.floor(seconds / 60).toLocaleString("de-DE")} min ${(seconds % 60).toLocaleString("de-DE")} s`}
      {offline && storage.heartbeat_enabled && last !== null ? ` · ${t("elmiCtl.hbFeedbackOffline")}` : ""}
    </p>
    <p className="text-muted-foreground">{t("elmiCtl.hbFeedbackHint")}</p>
  </div>;
}
