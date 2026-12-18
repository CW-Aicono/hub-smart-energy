import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ChevronDown, ChevronRight, Download, History } from "lucide-react";
import { downloadCsv } from "@/lib/chargingCsvExport";
import { ackKey, phaseFallback, pvCreditNotes, stationCurrentHintIds, responseWarning, berlinDateTime, berlinDayStartIso, CONTROL_LOG_CSV_COLUMNS, controlLogCsvRows, type ControlLogEntry } from "@/lib/storageControlLog";

const num = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "–" : Number(v).toLocaleString("de-DE", { maximumFractionDigits: digits });
const kw = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${num(v)} kW`);

/** Regelverlauf des Speichers: letzte Läufe, Zeitraum-Filter, Details und CSV-Export. */
export default function StorageControlHistoryCard({ storageId, storageName }: { storageId: string; storageName?: string | null }) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const [params, setParams] = useSearchParams();
  const from = params.get("logFrom") ?? "";
  const to = params.get("logTo") ?? "";
  const [open, setOpen] = useState<string | null>(null);

  const setDate = (key: "logFrom" | "logTo", value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
  };

  const filtered = !!from || !!to;
  const { data: entries = [], isLoading, error } = useQuery({
    queryKey: ["storage-control-log", storageId, from, to],
    refetchInterval: 60_000,
    queryFn: async () => {
      const body: Record<string, unknown> = { storageId, limit: filtered ? 5000 : 50 };
      const fromIso = from ? berlinDayStartIso(from) : null;
      const toIso = to ? berlinDayStartIso(to, 1) : null;
      if (fromIso) body.from = fromIso;
      if (toIso) body.to = toIso;
      const { data, error } = await supabase.functions.invoke("storage-control-log", { body });
      if (error) throw error;
      return ((data as any)?.entries ?? []) as ControlLogEntry[];
    },
  });

  const label = (group: string, key: string | null) => {
    if (!key) return "";
    const k = `ctlLog.${group}.${key}`;
    const text = t(k);
    return text === k ? key : text;
  };
  const stateLabel = (state: string) => {
    if (state === "manual") return t("ctlLog.state.manual");
    const k = `elmiCtl.state.${state}`;
    const text = t(k);
    return text === k ? state : text;
  };
  const anyLabel = (group: string, key: string | null) => (group === "state" && key ? stateLabel(key) : label(group, key));

  const exportCsv = () => {
    if (entries.length === 0) return;
    downloadCsv(
      `regelverlauf_${(storageName ?? "speicher").replace(/[^\w-]+/g, "_")}_${new Date().toISOString().slice(0, 10)}.csv`,
      CONTROL_LOG_CSV_COLUMNS.map((c) => t(`ctlLog.csv.${c}`)),
      controlLogCsvRows(entries, anyLabel),
    );
    toast({ title: t("ctlLog.exported") });
  };

  const currentHints = stationCurrentHintIds(entries);
  // Spalte „PV-Guthaben“ nur, wenn das PV-Konto im gezeigten Zeitraum gebucht hat.
  const showPvCredit = entries.some((e) => e.pv_credit_kwh != null || !!e.pv_credit_note);
  const signed = (v: number | null | undefined) => (v == null ? "" : `${v > 0 ? "+" : ""}${Number(v).toLocaleString("de-DE", { maximumFractionDigits: 3 })}`);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" />{t("ctlLog.title")}</CardTitle>
        <CardDescription>{t("ctlLog.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div><Label htmlFor="ctl-log-from">{t("ctlLog.from")}</Label><Input id="ctl-log-from" type="date" value={from} max={to || undefined} onChange={(e) => setDate("logFrom", e.target.value)} className="w-40" /></div>
          <div><Label htmlFor="ctl-log-to">{t("ctlLog.to")}</Label><Input id="ctl-log-to" type="date" value={to} min={from || undefined} onChange={(e) => setDate("logTo", e.target.value)} className="w-40" /></div>
          {filtered && <Button variant="ghost" onClick={() => { const n = new URLSearchParams(params); n.delete("logFrom"); n.delete("logTo"); setParams(n, { replace: true }); }}>{t("ctlLog.reset")}</Button>}
          <Button variant="outline" onClick={exportCsv} disabled={entries.length === 0} className="ml-auto"><Download className="h-4 w-4 mr-2" />{t("ctlLog.export")}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{filtered ? t("ctlLog.hintRange") : t("ctlLog.hintLast")}</p>

        {error ? <p className="text-sm text-destructive">{t("ctlLog.loadError")}</p>
          : isLoading ? <p className="text-sm text-muted-foreground">{t("common.loading")}</p>
          : entries.length === 0 ? <p className="text-sm text-muted-foreground">{t("ctlLog.empty")}</p>
          : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>{t("ctlLog.col.time")}</TableHead>
                    <TableHead>{t("ctlLog.col.event")}</TableHead>
                    <TableHead>{t("ctlLog.col.state")}</TableHead>
                    <TableHead className="text-right">{t("ctlLog.col.reference")}</TableHead>
                    <TableHead className="text-right">{t("ctlLog.col.setpoint")}</TableHead>
                    <TableHead className="text-right">{t("ctlLog.col.sentRaw")}</TableHead>
                    {showPvCredit && <TableHead className="text-right">{t("ctlLog.col.pvCredit")}</TableHead>}
                    <TableHead>{t("ctlLog.col.ack")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((e) => {
                    const ack = ackKey(e);
                    const warn = responseWarning(e);
                    const fallback = phaseFallback(e);
                    const isOpen = open === e.id;
                    return (
                      <Fragment key={e.id}>
                        <TableRow className="cursor-pointer" onClick={() => setOpen(isOpen ? null : e.id)}>
                          <TableCell><button type="button" aria-label={t("ctlLog.details")} aria-expanded={isOpen}>{isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</button></TableCell>
                          <TableCell className="whitespace-nowrap">{berlinDateTime(e.created_at)}</TableCell>
                          <TableCell>{label("event", e.event)}</TableCell>
                          <TableCell>{stateLabel(e.state)}{e.send_error && <span className="block text-xs text-destructive">{e.send_error}</span>}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">{kw(e.ref_kw)}{e.ref_age_s != null && <span className="block text-xs text-muted-foreground">{num(e.ref_age_s, 0)} s</span>}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">{kw(e.prev_setpoint_kw)} → {kw(e.setpoint_kw)}</TableCell>
                          <TableCell className="text-right">{num(e.sent_raw, 0)}</TableCell>
                          {showPvCredit && <TableCell className="text-right whitespace-nowrap">{e.pv_credit_kwh == null ? "–" : num(e.pv_credit_kwh, 2)}{e.pv_credit_delta_kwh ? <span className="block text-xs text-muted-foreground">{signed(e.pv_credit_delta_kwh)}</span> : null}</TableCell>}
                          <TableCell><div className="flex flex-wrap gap-1">
                            <Badge variant={ack === "confirmed" ? "default" : ack === "deviating" ? "destructive" : ack === "superseded" ? "outline" : "secondary"}>{t(`ctlLog.ack.${ack}`)}</Badge>
                            {warn && <Badge variant="destructive">{t(`ctlLog.response.${warn}`)}</Badge>}
                            {e.min_guard && <Badge variant="outline">{t("ctlLog.minGuard.on")}</Badge>}
                            {fallback && <Badge variant={fallback === "mismatch" ? "destructive" : "outline"}>{t(`ctlLog.phase.${fallback}`)}</Badge>}
                            {currentHints.has(e.id) && <Badge variant="outline">{t("ctlLog.stationCurrent.hint")}</Badge>}
                            {e.limiting === "pv_credit_empty" && <Badge variant="outline">{t("ctlLog.limit.pv_credit_empty")}</Badge>}
                            {pvCreditNotes(e).map((n) => <Badge key={n} variant={n === "unreadable" ? "destructive" : "outline"}>{t(`ctlLog.pvNote.${n}`)}</Badge>)}
                          </div></TableCell>
                        </TableRow>
                        {isOpen && (
                          <TableRow>
                            <TableCell />
                            <TableCell colSpan={showPvCredit ? 8 : 7}>
                              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2 text-sm">
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.source")}</dt><dd>{label("source", e.ref_source) || "–"}{e.ref_measured_at && ` · ${berlinDateTime(e.ref_measured_at)}`}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.limiting")}</dt><dd>{label("limit", e.limiting) || t("ctlLog.limit.none")}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.mode")}</dt><dd>{label("mode", e.mode ?? null) || "–"}{e.vehicle_charging != null && ` · ${label("vehicle", e.vehicle_charging ? "yes" : "no")}`}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.cap")}</dt><dd>{kw(e.cap_kw ?? null)}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.stationGrid")}</dt><dd>{kw(e.station_grid_kw ?? null)}{e.station_source && ` · ${label("stationSource", e.station_source)}`}</dd></div>
                                {e.pv_surplus_kw != null && <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.pv")}</dt><dd>{kw(e.pv_surplus_kw)} / {kw(e.pv_min_kw ?? null)}</dd></div>}
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.limits")}</dt><dd>{kw(e.max_charge_kw)} / {kw(e.max_discharge_kw)}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.inverter")}</dt><dd>{kw(e.inverter_kw)}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.inverterSource")}</dt><dd className="break-all">{e.inverter_source ? `${e.inverter_source} · ${berlinDateTime(e.inverter_at)}` : "–"}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.soc")}</dt><dd>{e.soc_pct === null ? t("ctlLog.socUnknown") : `${num(e.soc_pct, 0)} %`}{e.soc_stored_pct !== null && ` (${t("ctlLog.d.stored")} ${num(e.soc_stored_pct, 0)} %${e.soc_updated_at ? `, ${berlinDateTime(e.soc_updated_at)}` : ""})`}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.heartbeat")}</dt><dd>{e.heartbeat_enabled === null ? "–" : label("heartbeat", e.heartbeat_enabled ? "on" : "off")} · 1052: {num(e.heartbeat_ack, 0)}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.ack")}</dt><dd>{e.ack_raw === null ? "–" : `${num(e.ack_raw, 0)} · ${berlinDateTime(e.ack_at)}`}</dd></div>
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.response")}</dt><dd>{e.response_state ? `${label("response", e.response_state)} · ${kw(e.setpoint_kw)} → ${kw(e.response_kw ?? null)} · ${berlinDateTime(e.response_at)}` : "–"}{warn === "deviating" && e.setpoint_kw != null && Math.abs(e.setpoint_kw) < 5 && <span className="block text-xs text-destructive">{t("ctlLog.response.elmiMinHint")}</span>}</dd></div>
                                {e.phase_status && <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.phase")}</dt><dd>{label("phase", e.phase_status)}{[0, 1, 2].map((k) => ` · L${k + 1}: ${num(e.phase_values?.p_kw?.[k] ?? null, 2)} kW / ${num(e.phase_values?.load_a?.[k] ?? null)} A`).join("")}{e.phase_values?.cap_kw != null && ` · ${t("ctlLog.d.cap")}: ${kw(e.phase_values.cap_kw)}`}</dd></div>}
                                {e.load_mode === "static" && <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.loadMode")}</dt><dd>{t("ctlLog.loadMode.static")}{e.static_status === "station_missing" && <span className="block text-xs text-destructive">{t("ctlLog.static.station_missing")}</span>}</dd></div>}
                                {e.station_current_dev_a != null && <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.stationCurrent")}</dt><dd>{num(e.station_current_dev_a)} A</dd></div>}
                                {e.min_guard && <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.minGuard")}</dt><dd>{t("ctlLog.minGuard.hint")}</dd></div>}
                                <div><dt className="text-xs text-muted-foreground">{t("ctlLog.d.error")}</dt><dd>{e.send_error || "–"}</dd></div>
                              </dl>
                            </TableCell>
                          </TableRow>
                        )}
                      </Fragment>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
      </CardContent>
    </Card>
  );
}
