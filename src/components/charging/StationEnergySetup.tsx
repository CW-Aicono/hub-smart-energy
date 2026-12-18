import ElmiHeartbeatStatus from "@/components/charging/ElmiHeartbeatStatus";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useMeters } from "@/hooks/useMeters";
import { useLoxoneSensors } from "@/hooks/useLoxoneSensors";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { AlertTriangle, BatteryCharging, HeartPulse, ListChecks, Lock, Send, SlidersHorizontal, Table2 } from "lucide-react";
import LoxoneSourceFields from "@/components/charging/LoxoneSourceFields";
import { LoxoneLiveValues } from "@/components/charging/LoxoneLiveSourceCard";
import ElmiRegisterTable from "@/components/charging/ElmiRegisterTable";
import HousePhaseSection from "@/components/charging/HousePhaseSection";
import PvCreditSection from "@/components/charging/PvCreditSection";
import StorageControlHistoryCard from "@/components/charging/StorageControlHistoryCard";
import { berlinNowMinutes, MODE_COLORS, modeStyle, TimelineRow, WeekOverview, WeekScheduleSection } from "@/components/charging/EmsWeekSchedule";
import { Checkbox } from "@/components/ui/checkbox";
import { hiddenRegisterGroups, stationEnergySections, type StationEnergySection } from "@/lib/chargePointConnection";
import { buildStationSetupForm, fromFormSchedule, parseDe, scheduleDayRows, stationSetupBody, stationSetupEms, stationSetupInput, withBattery, withLoadMode, type MinPowerContext, type StationSetupForm } from "@/lib/stationEnergySetup";
import { resolveLoxoneSources, type LoxoneChargePointLive } from "@/lib/loxoneChargePoint";
import { useLinkedStorages } from "@/hooks/useLoxoneChargePointLive";
import { berlinWeekday, EMS_MIN_CONFIRM_BELOW_KW, EMS_MIN_POWER_FLOOR_KW, EMS_MIN_POWER_KW, fuseKw, scheduleModes, stationGridKwFromSensors, type ScheduleMode } from "../../../supabase/functions/_shared/storageEms";
import { batteryReported, MIN_SOC_CEIL_PCT, MIN_SOC_FLOOR_PCT, minPowerConfirmed, validateStationSetup } from "../../../supabase/functions/_shared/stationSetup";
import { sensorPowerKw } from "../../../supabase/functions/_shared/loxoneChargePointLive";
import { needsHouseMeter, staticGridKw, stationPhasesFromSensors } from "../../../supabase/functions/_shared/staticLimit";
import { elmiPowerLimits, minPowerLimitKw, storageSetpointFactor } from "../../../supabase/functions/_shared/elmiRegisterSettings";

interface Props {
  chargePoint: {
    id: string; tenant_id: string; location_id?: string | null; name: string;
    data_source?: string | null; loxone_integration_id?: string | null; loxone_bindings?: any;
  };
  live: LoxoneChargePointLive | undefined;
  canEdit: boolean;
}

const NONE = "__none__";
const num = (v: unknown, digits = 1) => Number(v ?? 0).toLocaleString("de-DE", { maximumFractionDigits: digits });
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) : "–");

/** Ein Schritt der Abfolge mit laufender Nummer. */
function Step({ n, title, hint, right, children }: { n: number; title: string; hint?: string; right?: ReactNode; children?: ReactNode }) {
  return (
    <section className="space-y-3 border-t pt-5 first:border-t-0 first:pt-0" data-step={n}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{n}</span>
          <div>
            <h3 className="text-sm font-semibold">{title}</h3>
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
          </div>
        </div>
        {right}
      </div>
      {children && <div className="space-y-3 sm:pl-9">{children}</div>}
    </section>
  );
}

/**
 * Energiemanagement einer ELMI-Station als Abfolge: Datenquelle → Miniserver → Sensoren → Leistungsbegrenzung →
 * Speicher ja/nein → Vorrang → Energiemanagement Speicher (Automatik/Manuell, Wochenplan, PV-Überschuss, Nullregelung) → Register → Regelverlauf.
 * Ohne Speicher stehen an der Stelle der verkürzte Wochenplan der Station und die Karte „Regelung“.
 * Ein Speichern für alles über `storage-control` (`station_setup`); die Regelung selbst bleibt unverändert.
 */
export default function StationEnergySetup({ chargePoint: cp, live, canEdit }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const qc = useQueryClient();
  const locationId = cp.location_id ?? undefined;

  const { data: storages, isLoading: storagesLoading } = useQuery({
    queryKey: ["energy-storages", cp.tenant_id, "cp-card"],
    enabled: !!cp.tenant_id,
    refetchInterval: 10_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("energy_storages").select("*").eq("tenant_id", cp.tenant_id).order("name");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });
  const storage = (storages ?? []).find((s) => s.charge_point_id === cp.id) ?? null;

  const { data: houseFuse, isLoading: fuseLoading } = useQuery({
    queryKey: ["location-grid-fuse", locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const { data, error } = await supabase.from("locations").select("grid_fuse_a").eq("id", locationId ?? "").eq("tenant_id", cp.tenant_id).maybeSingle();
      if (error) throw error;
      return ((data as any)?.grid_fuse_a ?? null) as number | null;
    },
  });

  const ready = !storagesLoading && !fuseLoading;
  const initial = useMemo(() => buildStationSetupForm(cp, storage, houseFuse ?? null),
    // Nur gespeicherte Einstellungen zählen, nicht jeder Statusabruf der Station.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cp.id, cp.data_source, cp.loxone_integration_id, JSON.stringify(cp.loxone_bindings ?? {}), houseFuse, storage?.id, storage?.updated_at]);
  const initialKey = JSON.stringify(initial);
  const [form, setForm] = useState<StationSetupForm | null>(null);
  const [serverErrors, setServerErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirmNoBattery, setConfirmNoBattery] = useState(false);
  const [confirmStatic, setConfirmStatic] = useState(false);
  const [manualKw, setManualKw] = useState("0");
  const today = berlinWeekday(new Date());
  const [selectedDay, setSelectedDay] = useState(today);

  // Formular nur neu füllen, wenn sich die gespeicherten Einstellungen ändern (auch nach dem Speichern).
  useEffect(() => {
    if (ready) setForm(JSON.parse(initialKey));
  }, [ready, initialKey]);

  const { meters } = useMeters(locationId);
  const { data: sensors = [] } = useLoxoneSensors(form?.lx.integrationId || undefined, "loxone_miniserver");
  const sensorById = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors]);
  const linkedStorage = useLinkedStorages([cp.id]).get(cp.id) ?? null;
  const now = useMemo(berlinNowMinutes, [storage?.last_setpoint_at]);

  if (!form) return null;

  const set = (patch: Partial<StationSetupForm>) => { setServerErrors([]); setForm((f) => (f ? { ...f, ...patch } : f)); };
  const fail = (message: string) => toast({ title: t("common.error"), description: message, variant: "destructive" });

  const sections = stationEnergySections({ dataSource: form.source, hasBattery: form.hasBattery });
  const has = (s: StationEnergySection) => sections.includes(s);
  const no = (s: StationEnergySection) => sections.indexOf(s) + 1;

  // Grenzen der ELMI (1074/1076) aus den Live-Werten; fehlt eine, wird die Obergrenze der Mindestleistung nicht geprüft.
  const limits = storage ? elmiPowerLimits(storage, sensors) : null;
  const minCtx: MinPowerContext = {
    limitKw: limits ? minPowerLimitKw(limits) : null,
    storedMinKw: storage?.min_setpoint_kw, confirmedAt: storage?.min_setpoint_confirmed_at, guardSince: storage?.min_setpoint_guard_since,
  };
  const ems = stationSetupEms(form, minCtx);
  const minKw = ems.minKw ?? null;
  const minText = num(minKw ?? Number(storage?.min_setpoint_kw ?? EMS_MIN_POWER_KW));
  const tm = (k: string) => t(k).replace("{min}", minText);
  const soc = { pct: storage?.current_soc_pct ?? null, updatedAt: storage?.soc_updated_at ?? null };
  const errors = [...new Set<string>([...validateStationSetup(stationSetupInput(form, !!cp.location_id, minCtx), soc), ...serverErrors])];
  const dirty = JSON.stringify(form) !== initialKey;
  const reportsBattery = batteryReported(soc.pct, soc.updatedAt);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["energy-storages"] });
    qc.invalidateQueries({ queryKey: ["location-grid-fuse", locationId] });
    qc.invalidateQueries({ queryKey: ["charge-points"] });
    qc.invalidateQueries({ queryKey: ["charge-point"] });
  };

  /** Ein Speichern für die ganze Abfolge: der Server prüft erneut und speichert alles oder nichts. */
  const save = async () => {
    if (errors.length > 0) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("storage-control", { body: stationSetupBody(cp.id, form) });
    setBusy(false);
    if (error || !data?.success) {
      const list: string[] = Array.isArray(data?.errors) ? data.errors : [];
      setServerErrors(list);
      fail(list.length ? list.map((e) => tm(`ems.err.${e}`)).join(" ") : (data?.error || error?.message || t("ems.saveFailed")));
      return;
    }
    toast({ title: t("stSetup.saved") });
    refresh();
  };

  /** Sofort-Aktionen an die Station (Heartbeat, Betriebsart, Sollwert von Hand); sie speichern keine Einstellungen. */
  const call = async (body: Record<string, unknown>) => {
    if (!storage) return null;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("storage-control", { body: { storageId: storage.id, ...body } });
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["energy-storages"] });
    if (error || !data?.success) { fail(data?.error || error?.message || t("elmiCtl.sendFailed")); return null; }
    return data;
  };
  const toggleHeartbeat = async (enabled: boolean) => {
    const r = await call({ action: "heartbeat", enabled });
    if (r) toast({ title: enabled ? t("elmiCtl.hbOn") : t("elmiCtl.hbOff") });
  };
  const setMode = async (mode: "auto" | "manual") => {
    const r = await call({ action: "mode", mode });
    if (!r) return;
    toast(mode === "auto"
      ? { title: t("elmiCtl.autoOn"), description: r.appliedKw != null ? `${t("elmiCtl.lastSetpoint")}: ${num(r.appliedKw)} kW` : undefined }
      : { title: t("elmiCtl.manualOn"), description: t("elmiCtl.manualOnHint") });
  };
  const sendManual = async () => {
    const kw = Number(String(manualKw).replace(",", "."));
    if (!Number.isFinite(kw)) return;
    const r = await call({ action: "setpoint", kw });
    if (r) toast({
      title: `${t("elmiCtl.sent")}: ${num(r.appliedKw)} kW`,
      description: [`${t("elmiCtl.sentRaw")}: ${num(r.sentValue, 3)}`, r.appliedKw !== kw ? (r.limiting ? `${t("elmiCtl.limitedBy")}: ${t(`ctlLog.limit.${r.limiting}`)}` : t("elmiCtl.limited")) : "", r.switchedToManual ? t("elmiCtl.switchedManual") : ""].filter(Boolean).join(" · "),
    });
  };

  const isAuto = storage?.control_mode === "zero_grid";
  const stateKey = isAuto ? (storage.zero_last_state ?? "waiting") : "off";
  const emsMode = isAuto ? storage.ems_last_mode ?? "idle" : null;
  const hbSaved = !!storage?.heartbeat_control_uuid && !!storage?.setpoint_integration_id;
  const houseKw = fuseKw(ems.houseFuseA);
  const stationKw = fuseKw(ems.stationLimitA);
  const limitText = (v: number | null | undefined) => (v == null ? "–" : `${num(v)} kW`);
  const isStatic = form.loadMode === "static";
  // Statisch: dieselbe Rechnung wie im Regler, mit den aktuellen Werten der Station.
  const staticLive = isStatic ? staticGridKw({
    houseFuseA: ems.houseFuseA, stationLimitA: ems.stationLimitA, marginKw: ems.marginKw, currentSetpointKw: Number(storage?.last_setpoint_kw ?? 0),
    stationMeasuredKw: stationGridKwFromSensors(form.registerBindings, sensors as any),
    stationPhases: form.houseMeasureMode === "phase" ? stationPhasesFromSensors(form.registerBindings, sensors as any) : undefined,
  }) : null;
  const staticDropped = form.schedule.windows.filter((w) => needsHouseMeter(w.mode)).length;
  const modeToggle = storage && (
    <>
                <div className="flex flex-wrap items-center gap-4">
                  <div className="inline-flex rounded-full border p-0.5" role="group" aria-label={t("elmiCtl.mode")}>
                    <Button size="sm" className="rounded-full" variant={isAuto ? "default" : "ghost"} aria-pressed={isAuto}
                      onClick={() => !isAuto && setMode("auto")} disabled={!canEdit || busy || dirty}>{t("elmiCtl.modeAuto")}</Button>
                    <Button size="sm" className="rounded-full" variant={!isAuto ? "default" : "ghost"} aria-pressed={!isAuto}
                      onClick={() => isAuto && setMode("manual")} disabled={!canEdit || busy || dirty}>{t("elmiCtl.modeManual")}</Button>
                  </div>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{t("elmiCtl.lastSetpoint")}: </span>
                    <span className="font-semibold">{storage.last_setpoint_at ? `${num(storage.last_setpoint_kw)} kW (→ ${num(Number(storage.last_setpoint_kw ?? 0) * storageSetpointFactor(storage), 3)})` : "–"}</span>
                    <span className="text-xs text-muted-foreground"> · {when(storage.last_setpoint_at)}</span>
                  </p>
                </div>
                {dirty && <p className="text-xs text-muted-foreground">{t("stSetup.saveFirst")}</p>}
                {storage.last_setpoint_error && <p className="text-sm text-destructive">{t("elmiCtl.lastError")}: {storage.last_setpoint_error}</p>}
    </>
  );
  const manualControl = storage && (
    <>
                {canEdit && (
                  <div className="space-y-1">
                    <Label htmlFor="st-manual">{t("stSetup.manualTitle")}</Label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input id="st-manual" className="w-24" inputMode="decimal" value={manualKw} onChange={(e) => setManualKw(e.target.value)} aria-label={t("elmiCtl.manualKw")} />
                      <span className="text-sm text-muted-foreground">kW</span>
                      <Button size="sm" variant="outline" onClick={sendManual} disabled={busy || !storage.setpoint_control_uuid || !storage.setpoint_integration_id}>
                        <Send className="h-3.5 w-3.5 mr-1" />{t("elmiCtl.send")}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">{t("elmiCtl.manualHint")}</p>
                  </div>
                )}
    </>
  );
  const minSocField = (
                <div><Label htmlFor="elmi-soc">{t("elmiCtl.minSoc")} (%)</Label><Input id="elmi-soc" type="number" min={MIN_SOC_FLOOR_PCT} max={MIN_SOC_CEIL_PCT} step="1" value={form.minSocPct.replace(",", ".")} onChange={(e) => set({ minSocPct: e.target.value })}
                    onBlur={() => set({ minSocPct: String(Math.min(MIN_SOC_CEIL_PCT, Math.max(MIN_SOC_FLOOR_PCT, parseDe(form.minSocPct) ?? MIN_SOC_FLOOR_PCT))).replace(".", ",") })} disabled={!canEdit} />
                  <p className="text-xs text-muted-foreground mt-1">{t("stSetup.minSocRange")}</p></div>
  );
  // Mindestleistung: unter 5 kW ist die Bestätigung nötig, solange sie für diesen Wert nicht schon vorliegt (oder der Schutz gilt).
  const minNeedsConfirm = minKw !== null && minKw >= EMS_MIN_POWER_FLOOR_KW && minKw < EMS_MIN_CONFIRM_BELOW_KW
    && !minPowerConfirmed({ minKw, checked: false, storedMinKw: minCtx.storedMinKw, storedConfirmedAt: minCtx.confirmedAt, guardSince: minCtx.guardSince });
  const minGuardActive = !!storage?.min_setpoint_guard_since && Number(storage?.min_setpoint_kw ?? EMS_MIN_POWER_KW) < EMS_MIN_CONFIRM_BELOW_KW;
  const minPowerSection = (
    <section className="space-y-3" data-testid="min-power-section">
      <div>
        <h3 className="text-sm font-semibold">{t("stSetup.minPowerTitle")}</h3>
        <p className="text-xs text-muted-foreground">{t("stSetup.minPowerDesc")}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
        <div><Label htmlFor="st-min-power">{t("stSetup.minPower")}</Label>
          <Input id="st-min-power" inputMode="decimal" value={form.minSetpointKw} onChange={(e) => set({ minSetpointKw: e.target.value, minConfirmed: false })} disabled={!canEdit} placeholder={String(EMS_MIN_POWER_KW)} />
          <p className="text-xs text-muted-foreground mt-1">
            {minCtx.limitKw === null ? t("stSetup.minPowerNoLimits") : t("stSetup.minPowerRange").replace("{max}", num(minCtx.limitKw))}
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("stSetup.minPowerElmiHint")}</p>
      {minGuardActive && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="status" data-testid="min-guard-hint">
          <AlertTriangle className="mr-1 inline h-4 w-4 text-destructive" />{t("stSetup.minGuardActive").replace("{since}", when(storage?.min_setpoint_guard_since))}
        </p>
      )}
      {minNeedsConfirm && (
        <div className="flex items-start gap-2">
          <Checkbox id="st-min-confirm" checked={form.minConfirmed} onCheckedChange={(v) => set({ minConfirmed: v === true })} disabled={!canEdit} />
          <Label htmlFor="st-min-confirm" className="text-sm font-normal leading-snug">{t("stSetup.minPowerConfirm").replace("{min}", minText)}</Label>
        </div>
      )}
      {!minNeedsConfirm && minKw !== null && minKw < EMS_MIN_CONFIRM_BELOW_KW && minCtx.confirmedAt && (
        <p className="text-xs text-muted-foreground">{t("stSetup.minPowerConfirmedAt").replace("{at}", when(minCtx.confirmedAt))}</p>
      )}
    </section>
  );
  // Ohne gespeicherten Eintrag gibt es noch keine Betriebsart: dann die Einstellungen der Automatik zeigen.
  const showAuto = !storage || isAuto;
  const liveValue = (key: string) => {
    const s = sensorById.get(storage?.register_bindings?.[key] ?? "");
    return s ? `${s.rawValue != null ? num(s.rawValue, 2) : s.value} ${s.unit ?? ""}`.trim() : null;
  };
  const usedModes = scheduleModes(ems.schedule);
  // Übersichten zeigen den Stand des Formulars – bei einer nicht umgewandelten Station mit ihrer weiter geltenden Grundeinstellung.
  const shownSchedule = fromFormSchedule(form.schedule);
  const dayRows = scheduleDayRows(shownSchedule, selectedDay);
  // „Nullregelung nur mit PV-Strom“ erscheint nur mit eingeschaltetem PV-Konto (oder wenn ein Fenster sie schon nutzt).
  const usesPvZero = usedModes.includes("pv_zero_grid");
  const DAY_MODES: ScheduleMode[] = form.hasBattery
    ? ["zero_grid", ...(form.pvCreditEnabled || usesPvZero ? ["pv_zero_grid" as const] : []), "grid_charge", "pv_surplus"]
    : ["pv_surplus", "grid_max"];
  const weekOverview = <WeekOverview schedule={shownSchedule} modes={DAY_MODES} today={today} selected={selectedDay} now={now} onSelect={setSelectedDay} />;
  const dayOverview = (
    <section className="space-y-2" data-testid="day-overview">
      <h3 className="text-sm font-semibold">{t("ems.dayTitle")} – {t(`ems.dayLong.${selectedDay}`)}{selectedDay === today ? ` (${t("ems.today")})` : ""}</h3>
      {DAY_MODES.map((mode) => <TimelineRow key={mode} label={t(`ems.sched.${mode}`)} segments={dayRows[mode] ?? []} className={MODE_COLORS[mode]} style={modeStyle(mode)} now={selectedDay === today ? now : null} />)}
      <div className="grid grid-cols-[7rem_1fr] gap-3 text-[10px] text-muted-foreground"><span /><div className="flex justify-between"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></div>
    </section>
  );
  const pvSettings = usedModes.includes("pv_surplus") && (
    <section className="space-y-3" data-testid="pv-settings">
      <div>
        <h3 className="text-sm font-semibold">{t("ems.secPvSettings")}</h3>
        <p className="text-xs text-muted-foreground">{t(form.hasBattery ? "ems.pvHint" : "ems.pvHintNoBattery")}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
        <div><Label htmlFor="st-pv-buffer">{t("ems.pvBuffer")}</Label>
          <Input id="st-pv-buffer" inputMode="decimal" value={form.pvBufferKw} onChange={(e) => set({ pvBufferKw: e.target.value })} disabled={!canEdit} />
          <p className="text-xs text-muted-foreground mt-1">{t("stSetup.pvBufferHint")}</p>
        </div>
        <div><Label htmlFor="st-pv-min">{tm("ems.pvMin")}</Label>
          <Input id="st-pv-min" inputMode="decimal" value={form.pvMinKw} onChange={(e) => set({ pvMinKw: e.target.value })} disabled={!canEdit} placeholder={minText} />
          <p className="text-xs text-muted-foreground mt-1">{tm("ems.pvMinHint")}</p>
        </div>
      </div>
    </section>
  );
  const auto = resolveLoxoneSources({}, linkedStorage, form.lx.integrationId || null).auto;
  const lxFields = (only: "miniserver" | "power" | "energy") => (
    <LoxoneSourceFields tenantId={cp.tenant_id} locationId={cp.location_id} value={form.lx} onChange={(lx) => set({ lx })}
      disabled={!canEdit} extended hideOptional auto={auto} only={only} />
  );
  const needsMiniserver = <p className="text-xs text-muted-foreground">{t("stSetup.chooseMiniserverFirst")}</p>;

  return (
    <>
      {/* Schritte 1 bis 8: allgemeine Angaben, dann die Frage nach dem Speicher, dann die Funktionen der Station */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><ListChecks className="h-4 w-4" />{t("stSetup.title")}</CardTitle>
          <CardDescription>{t("stSetup.desc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {cp.data_source === "loxone" && <LoxoneLiveValues live={live} />}

          <Step n={no("source")} title={t("lxCp.source")} hint={form.source === "ocpp" ? t("stSetup.ocppDone") : undefined}>
            <div className="max-w-sm">
              <Select value={form.source} onValueChange={(v) => set({ source: v === "loxone" ? "loxone" : "ocpp" })} disabled={!canEdit}>
                <SelectTrigger aria-label={t("lxCp.source")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ocpp">{t("lxCp.sourceOcpp")}</SelectItem>
                  <SelectItem value="loxone">{t("lxCp.sourceLoxone")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </Step>

          {has("miniserver") && (
            <Step n={no("miniserver")} title={t("stSetup.miniserver")} hint={t("stSetup.miniserverHint")}>
              <div className="max-w-xl">{lxFields("miniserver")}</div>
              <div className="grid md:grid-cols-3 gap-3">
                <div><Label htmlFor="st-setpoint">{t("elmiCtl.setpointInput")}</Label>
                  <Input id="st-setpoint" value={form.setpointControlUuid} onChange={(e) => set({ setpointControlUuid: e.target.value })} placeholder="1a2b3c4d-…" disabled={!canEdit} />
                </div>
                <div><Label htmlFor="st-heartbeat">{t("elmiCtl.heartbeatInput")}</Label>
                  <Input id="st-heartbeat" value={form.heartbeatControlUuid} onChange={(e) => set({ heartbeatControlUuid: e.target.value })} placeholder="1a2b3c4d-…" disabled={!canEdit} />
                </div>
                <div><Label>{t("elmiCtl.hbMode")}</Label>
                  <Select value={form.heartbeatMode} onValueChange={(v) => set({ heartbeatMode: v as StationSetupForm["heartbeatMode"] })} disabled={!canEdit}>
                    <SelectTrigger aria-label={t("elmiCtl.hbMode")}><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pulse">{t("elmiCtl.hbMode.pulse")}</SelectItem>
                      <SelectItem value="counter">{t("elmiCtl.hbMode.counter")}</SelectItem>
                      <SelectItem value="enable">{t("elmiCtl.hbMode.enable")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center justify-between gap-3 rounded-md border p-3">
                <div>
                  <Label className="flex items-center gap-1.5"><HeartPulse className="h-4 w-4" />{t("elmiCtl.heartbeat")}</Label>
                  {!hbSaved ? <p className="text-xs text-muted-foreground">{t("elmiCtl.hbNeedsInput")}</p> : <ElmiHeartbeatStatus storage={storage} seenAt={live?.heartbeatSeenAt} />}
                  <p className="text-xs text-muted-foreground">{t("elmiCtl.hbHint")}</p>
                </div>
                <Switch checked={!!storage?.heartbeat_enabled} onCheckedChange={toggleHeartbeat} disabled={!canEdit || !hbSaved || busy} aria-label={t("elmiCtl.heartbeat")} />
              </div>
            </Step>
          )}

          {has("powerSensors") && (
            <Step n={no("powerSensors")} title={t("stSetup.powerSensors")}>
              {form.lx.integrationId ? <div className="max-w-xl">{lxFields("power")}</div> : needsMiniserver}
            </Step>
          )}

          {has("energySensor") && (
            <Step n={no("energySensor")} title={t("stSetup.energySensor")}>
              {form.lx.integrationId ? <div className="max-w-xl">{lxFields("energy")}</div> : needsMiniserver}
            </Step>
          )}

          {has("limits") && (
            <Step n={no("limits")} title={t("ems.secLimit")} hint={t("ems.limitHint")}>
              <div data-testid="load-mode">
                <Label className="block">{t("stSetup.loadMode")}</Label>
                <div className="mt-1 inline-flex flex-wrap rounded-full border p-0.5" role="group" aria-label={t("stSetup.loadMode")}>
                  {(["dynamic", "static"] as const).map((m) => (
                    <Button key={m} type="button" size="sm" className="rounded-full" variant={form.loadMode === m ? "default" : "ghost"} aria-pressed={form.loadMode === m}
                      disabled={!canEdit || busy}
                      onClick={() => { if (m === form.loadMode) return; if (m === "static") setConfirmStatic(true); else set(withLoadMode(form, "dynamic")); }}>
                      {t(`stSetup.loadMode.${m}`)}
                    </Button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t(isStatic ? "stSetup.loadMode.staticHint" : "stSetup.loadMode.dynamicHint")}</p>
              </div>
              <div className="grid md:grid-cols-3 gap-3">
                <div><Label htmlFor="ems-house">{t("ems.houseFuse")}</Label>
                  <Input id="ems-house" inputMode="decimal" value={form.houseFuseA} onChange={(e) => set({ houseFuseA: e.target.value })} disabled={!canEdit} placeholder="63" />
                  <p className="text-xs text-muted-foreground mt-1">{houseKw !== null ? `≈ ${num(houseKw)} kW` : t("ems.required")}</p>
                </div>
                <div><Label htmlFor="ems-station">{t("ems.stationLimit")}</Label>
                  <Input id="ems-station" inputMode="decimal" value={form.stationLimitA} onChange={(e) => set({ stationLimitA: e.target.value })} disabled={!canEdit} placeholder="63" />
                  <p className="text-xs text-muted-foreground mt-1">{stationKw !== null ? `≈ ${num(stationKw)} kW` : t("ems.required")}</p>
                </div>
                <div><Label htmlFor="ems-margin">{t("ems.margin")}</Label>
                  <Input id="ems-margin" inputMode="decimal" value={form.marginKw} onChange={(e) => set({ marginKw: e.target.value })} disabled={!canEdit} />
                </div>
              </div>
              {isStatic && (
                <div className="space-y-2" data-testid="static-load">
                  <div>
                    <Label className="block">{t("stSetup.staticBy")}</Label>
                    <div className="mt-1 inline-flex flex-wrap rounded-full border p-0.5" role="group" aria-label={t("stSetup.staticBy")}>
                      {(["total", "phase"] as const).map((m) => (
                        <Button key={m} type="button" size="sm" className="rounded-full" variant={form.houseMeasureMode === m ? "default" : "ghost"} aria-pressed={form.houseMeasureMode === m}
                          onClick={() => set({ houseMeasureMode: m })} disabled={!canEdit}>{t(`stSetup.houseMeasure.${m}`)}</Button>
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{t(form.houseMeasureMode === "phase" ? "stSetup.staticByPhaseHint" : "stSetup.staticByTotalHint")}</p>
                  </div>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{t("stSetup.staticFixed")}: </span>
                    <span className="font-semibold">{staticLive ? `${num(staticLive.fixedKw)} kW` : t("ems.required")}</span>
                    {staticLive && staticLive.capKw < staticLive.fixedKw && <span className="text-muted-foreground"> · {t("stSetup.staticNow")}: {num(staticLive.capKw)} kW</span>}
                  </p>
                  {staticLive?.status === "station_missing" && (
                    <p className="flex items-start gap-1.5 text-xs text-muted-foreground" role="status"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t("stSetup.staticMissing")}</p>
                  )}
                </div>
              )}
              {!isStatic && <div className="max-w-sm"><Label>{t("stSetup.refMeter")}</Label>
                <Select value={form.refMeterId || NONE} onValueChange={(v) => set({ refMeterId: v === NONE ? "" : v })} disabled={!canEdit}>
                  <SelectTrigger aria-label={t("stSetup.refMeter")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>–</SelectItem>
                    {meters.filter((m: any) => !m.is_archived).map((m: any) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">{t("stSetup.refMeterHint")}</p>
              </div>}
              {!isStatic && form.lx.integrationId && (
                <HousePhaseSection form={form} onChange={set} sensors={sensors} canEdit={canEdit}
                  houseFuseA={ems.houseFuseA} marginKw={ems.marginKw}
                  gridKw={sensorPowerKw(sensorById.get((meters.find((m: any) => m.id === form.refMeterId) as any)?.sensor_uuid ?? "") as any)}
                  stationKw={stationGridKwFromSensors(form.registerBindings, sensors as any) ?? Number(storage?.last_setpoint_kw ?? 0)} />
              )}
            </Step>
          )}

          {has("battery") && (
            <Step n={no("battery")} title={t("ems.hasBattery")} hint={t("ems.hasBatteryHint")}
              right={<Switch id="ems-battery" checked={form.hasBattery} disabled={!canEdit || busy} aria-label={t("ems.hasBattery")}
                onCheckedChange={(v) => (v ? set(withBattery(form, true)) : setConfirmNoBattery(true))} />}>
              {form.hasBattery && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3" data-testid="battery-data">
                  <div>
                    <Label htmlFor="st-capacity">{t("stSetup.capacity")}</Label>
                    <Input id="st-capacity" inputMode="decimal" value={form.capacityKwh} onChange={(e) => set({ capacityKwh: e.target.value })} disabled={!canEdit}
                      aria-invalid={errors.includes("capacity_invalid")} />
                    <p className="mt-1 text-xs text-muted-foreground">{t("stSetup.capacityHint")}</p>
                  </div>
                  <div>
                    <Label htmlFor="st-efficiency">{t("stSetup.efficiency")}</Label>
                    <Input id="st-efficiency" inputMode="decimal" value={form.efficiencyPct} onChange={(e) => set({ efficiencyPct: e.target.value })} disabled={!canEdit}
                      aria-invalid={errors.includes("pv_efficiency_invalid")} />
                    <p className="mt-1 text-xs text-muted-foreground">{t("stSetup.efficiencyHint")}</p>
                  </div>
                </div>
              )}
              {!form.hasBattery && reportsBattery && (
                <p className="flex items-start gap-1.5 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive" role="alert">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{t("stSetup.batteryReported").replace("{soc}", num(soc.pct, 0))}
                </p>
              )}
            </Step>
          )}

          {has("pv") && (
            <Step n={no("pv")} title={t("stSetup.stationScheduleTitle")}>
              {weekOverview}
              {dayOverview}
              <WeekScheduleSection schedule={form.schedule} hasBattery={false} canEdit={canEdit} onChange={(schedule) => set({ schedule })} staticLoad={isStatic} />
              {pvSettings}
            </Step>
          )}

          {has("priority") && (
            <Step n={no("priority")} title={t("ems.secPriority")} hint={t(`ems.priorityHint.${form.priority}`)}>
              <div className="inline-flex rounded-full border p-0.5" role="group" aria-label={t("ems.secPriority")}>
                {(["storage", "vehicle"] as const).map((p) => (
                  <Button key={p} type="button" size="sm" className="rounded-full" variant={form.priority === p ? "default" : "ghost"} aria-pressed={form.priority === p}
                    onClick={() => set({ priority: p })} disabled={!canEdit || busy}>{t(`ems.priority.${p}`)}</Button>
                ))}
              </div>
            </Step>
          )}
        </CardContent>
      </Card>

      {/* Regelung: erst scharf schalten, wenn oben alles eingetragen und gespeichert ist */}
      {has("mode") && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-4 w-4" />{no("mode")}. {t("stSetup.modeTitle")}</CardTitle>
              {storage && (
                <div className="flex flex-wrap gap-2">
                  {isAuto && storage.ems_vehicle_charging && <Badge variant="outline">{t("ems.vehicleCharging")}</Badge>}
                  <Badge variant={emsMode && emsMode !== "idle" ? "default" : "secondary"}>{emsMode ? t(`ems.mode.${emsMode}`) : t("ems.mode.manual")}</Badge>
                  {isAuto && <Badge variant={stateKey === "active" ? "default" : "secondary"}>{t(`elmiCtl.state.${stateKey}`)}</Badge>}
                </div>
              )}
            </div>
            <CardDescription>{t(isAuto ? "elmiCtl.modeAutoHint" : "elmiCtl.modeManualHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!storage ? <p className="text-sm text-muted-foreground">{t("stSetup.modeNoStorage")}</p> : (
              <>
                {modeToggle}
                {manualControl}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Energiemanagement Speicher: nur mit Batteriespeicher */}
      {has("storage") && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><BatteryCharging className="h-4 w-4" />{no("storage")}. {t("stSetup.storageTitle")}</CardTitle>
            <CardDescription>{t("stSetup.storageDesc")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.soc")}</p>
                <p className="font-semibold">{liveValue("soc_pct") ?? (storage?.current_soc_pct != null ? `${num(storage.current_soc_pct, 0)} %` : "–")}</p>
                <p className="text-xs text-muted-foreground">{when(storage?.soc_updated_at)}</p></div>
              <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.maxCharge")}</p><p className="font-semibold">{limitText(limits?.maxChargeKw)}</p></div>
              <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.maxDischarge")}</p><p className="font-semibold">{limitText(limits?.maxDischargeKw)}</p></div>
            </div>

            <section className="space-y-3" data-testid="storage-mode">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">{t("stSetup.zeroModeTitle")}</h3>
                {storage && (
                  <div className="flex flex-wrap gap-2">
                    {isAuto && storage.ems_vehicle_charging && <Badge variant="outline">{t("ems.vehicleCharging")}</Badge>}
                    <Badge variant={emsMode && emsMode !== "idle" ? "default" : "secondary"}>{emsMode ? t(`ems.mode.${emsMode}`) : t("ems.mode.manual")}</Badge>
                    {isAuto && <Badge variant={stateKey === "active" ? "default" : "secondary"}>{t(`elmiCtl.state.${stateKey}`)}</Badge>}
                  </div>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t(!storage ? "stSetup.modeNoStorage" : isAuto ? "stSetup.zeroModeAutoHint" : "stSetup.zeroModeManualHint")}</p>
              {modeToggle}
              {!showAuto && manualControl}
              {!showAuto && <div className="grid grid-cols-2 md:grid-cols-4 gap-3">{minSocField}</div>}
            </section>

            {showAuto && (<>
            {weekOverview}
            {dayOverview}
            <p className="text-xs text-muted-foreground">
              {t("ems.day.active")}: <span className="font-medium text-foreground">{emsMode ? t(`ems.mode.${emsMode}`) : t("ems.mode.manual")}</span>
              {isAuto && storage.zero_last_state ? ` · ${t(`elmiCtl.state.${storage.zero_last_state}`)}` : ""}
            </p>

            <WeekScheduleSection schedule={form.schedule} hasBattery canEdit={canEdit} onChange={(schedule) => set({ schedule })} minKw={minKw ?? EMS_MIN_POWER_KW}
              pvCredit={form.pvCreditEnabled} staticLoad={isStatic} />

            {minPowerSection}

            {isStatic
              ? <p className="rounded-md border p-3 text-xs text-muted-foreground" data-testid="static-pv-hint">{t("stSetup.staticNoPv")}</p>
              : <PvCreditSection form={form} onChange={set} canEdit={canEdit} busy={busy} storage={storage} usesMode={usesPvZero} errors={errors} />}

            {pvSettings}

            <section className="space-y-3" data-testid="zero-grid-section">
              <div>
                <h3 className="text-sm font-semibold">{t("ems.secZeroSettings")}</h3>
                <p className="text-xs text-muted-foreground">{t(usedModes.includes("zero_grid") ? "elmiCtl.zeroHint" : "stSetup.zeroOffHint")}</p>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {usedModes.includes("zero_grid") && <div><Label htmlFor="elmi-buf">{t("elmiCtl.buffer")} (kW)</Label><Input id="elmi-buf" inputMode="decimal" value={form.zeroBufferKw} onChange={(e) => set({ zeroBufferKw: e.target.value })} disabled={!canEdit} /></div>}
                {minSocField}
              </div>
              <p className="text-xs text-muted-foreground flex items-center gap-1"><Lock className="h-3 w-3" />{t("elmiCtl.safety").replace("{min}", minText)}</p>
            </section>
            </>)}
          </CardContent>
        </Card>
      )}

      {has("registers") && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Table2 className="h-4 w-4" />{no("registers")}. {t("elmiCtl.secRegisters")}</CardTitle>
            <CardDescription>{t("elmiCtl.registersHint")}</CardDescription>
          </CardHeader>
          <CardContent>
            <ElmiRegisterTable
              bindings={form.registerBindings}
              onBind={(key, id) => {
                const next = { ...form.registerBindings };
                if (id) next[key] = id; else delete next[key];
                set({ registerBindings: next });
              }}
              sensors={sensors} canEdit={canEdit} canBind={!!form.lx.integrationId} powerUnit="kW"
              hiddenGroups={hiddenRegisterGroups(form.hasBattery)}
              setPowerValue={storage?.last_setpoint_at ? `${num(storage.last_setpoint_kw)} kW` : "–"}
              heartbeatOn={!!storage?.heartbeat_enabled}
            />
          </CardContent>
        </Card>
      )}

      {/* Ein Speichern-Knopf für die ganze Abfolge */}
      {canEdit && (
        <div className="sticky bottom-4 z-10 space-y-3 rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur" data-testid="station-setup-save">
          {errors.length > 0 && (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="alert">
              <p className="flex items-center gap-1.5 font-medium text-destructive"><AlertTriangle className="h-4 w-4" />{t("ems.missing")}</p>
              <ul className="mt-1 list-disc pl-5 text-muted-foreground">{errors.map((e) => <li key={e}>{tm(`ems.err.${e}`)}</li>)}</ul>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">{dirty ? t("stSetup.unsaved") : t("stSetup.allSaved")}</p>
            <Button onClick={save} disabled={busy || !dirty || errors.length > 0}>{t("stSetup.saveAll")}</Button>
          </div>
          {form.source === "loxone" && <p className="text-xs text-muted-foreground">{t("ems.riskNote")}</p>}
        </div>
      )}

      {has("history") && storage && <StorageControlHistoryCard storageId={storage.id} storageName={storage.name} />}

      <AlertDialog open={confirmStatic} onOpenChange={setConfirmStatic}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("stSetup.staticConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("stSetup.staticConfirmText")}
              {(staticDropped > 0 || form.pvCreditEnabled) && <span className="mt-2 block">{t("stSetup.staticConfirmDrops").replace("{n}", String(staticDropped))}</span>}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => set(withLoadMode(form, "static"))}>{t("stSetup.staticConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmNoBattery} onOpenChange={setConfirmNoBattery}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("stSetup.batteryOffTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("stSetup.batteryOffText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => set(withBattery(form, false))}>{t("stSetup.batteryOffConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
