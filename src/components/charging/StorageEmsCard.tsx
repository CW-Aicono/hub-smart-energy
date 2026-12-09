import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import {
  EMS_MIN_POWER_KW, fuseKw, normalizeChargePlan, validateEmsSettings, windowSegments,
  type ChargePlan, type ChargeWindow, type EmsPriority,
} from "../../../supabase/functions/_shared/storageEms";

interface Props {
  storage: any;
  locationId?: string | null;
  canEdit: boolean;
}

const de = (v: number, digits = 1) => v.toLocaleString("de-DE", { maximumFractionDigits: digits });
const parse = (v: string): number | null => {
  if (v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const berlinNowMinutes = () => {
  const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":").map(Number);
  return h * 60 + m;
};
const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Eine Zeile der Tagesübersicht: Zeitfenster als Balken über 24 Stunden. */
function TimelineRow({ label, segments, className, now }: { label: string; segments: Array<[number, number]>; className: string; now: number }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
      <span className="text-xs text-muted-foreground truncate">{label}</span>
      <div className="relative h-3 rounded-full bg-muted overflow-hidden">
        {segments.map(([from, to], i) => (
          <div key={i} className={`absolute inset-y-0 ${className}`} style={{ left: `${(from / 1440) * 100}%`, width: `${((to - from) / 1440) * 100}%` }} />
        ))}
        <div className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${(now / 1440) * 100}%` }} />
      </div>
    </div>
  );
}

/**
 * Gemeinsames Energiemanagement einer ELMI-Station über Modbus: Leistungsbegrenzung, Ladeplan,
 * PV-Überschussladen und Vorrang. Jeder Bereich hat eigene Pflichtangaben; gespeichert wird über den
 * Server, der dieselben Regeln prüft (storageEms.ts).
 */
export default function StorageEmsCard({ storage, locationId, canEdit }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [serverErrors, setServerErrors] = useState<string[]>([]);

  const { data: houseFuse } = useQuery({
    queryKey: ["location-grid-fuse", locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const { data, error } = await supabase.from("locations").select("grid_fuse_a").eq("id", locationId ?? "").eq("tenant_id", storage.tenant_id).maybeSingle();
      if (error) throw error;
      return ((data as any)?.grid_fuse_a ?? null) as number | null;
    },
  });

  const [form, setForm] = useState<{ hasBattery: boolean; houseFuseA: string; stationLimitA: string; marginKw: string; pvSurplus: boolean; priority: EmsPriority; plan: ChargePlan; powerKw: string; targetSoc: string } | null>(null);
  useEffect(() => {
    if (houseFuse === undefined && locationId) return;
    const plan = normalizeChargePlan(storage.ems_charge_plan);
    setForm({
      hasBattery: storage.has_battery !== false,
      houseFuseA: houseFuse != null ? String(houseFuse).replace(".", ",") : "",
      stationLimitA: storage.station_limit_a != null ? String(storage.station_limit_a).replace(".", ",") : "",
      marginKw: String(storage.ems_margin_kw ?? 2).replace(".", ","),
      pvSurplus: !!storage.ems_pv_surplus,
      priority: storage.ems_priority === "vehicle" ? "vehicle" : "storage",
      plan,
      powerKw: plan.power_kw != null ? String(plan.power_kw).replace(".", ",") : "",
      targetSoc: String(plan.target_soc_pct),
    });
    // Nur bei anderem Speicher oder nach dem Speichern neu füllen, nicht bei jedem Statusabruf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage.id, houseFuse, locationId, JSON.stringify(storage.ems_charge_plan), storage.ems_pv_surplus, storage.ems_priority, storage.station_limit_a, storage.ems_margin_kw, storage.has_battery]);

  const now = useMemo(berlinNowMinutes, [storage.last_setpoint_at]);
  if (!form) return null;

  const set = (patch: Partial<NonNullable<typeof form>>) => { setServerErrors([]); setForm((f) => (f ? { ...f, ...patch } : f)); };
  const setPlan = (patch: Partial<ChargePlan>) => set({ plan: { ...form.plan, ...patch } });
  const setWindow = (index: number, patch: Partial<ChargeWindow>) =>
    setPlan({ windows: form.plan.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)) });

  const settings = {
    hasBattery: form.hasBattery,
    houseFuseA: parse(form.houseFuseA),
    stationLimitA: parse(form.stationLimitA),
    marginKw: parse(form.marginKw) ?? 0,
    plan: { ...form.plan, enabled: form.hasBattery && form.plan.enabled, power_kw: parse(form.powerKw), target_soc_pct: parse(form.targetSoc) ?? 100 },
    pvSurplus: form.pvSurplus,
    priority: form.hasBattery ? form.priority : ("storage" as const),
  };
  const zeroMode = storage.zero_schedule_mode === "window" ? "window" as const : "always" as const;
  const zeroStart = String(storage.zero_window_start ?? "22:00").slice(0, 5);
  const zeroEnd = String(storage.zero_window_end ?? "08:00").slice(0, 5);
  const errors = [...new Set([...validateEmsSettings(settings, { hasRefMeter: !!storage.zero_ref_meter_id, zeroScheduleMode: zeroMode, zeroWindowStart: zeroStart, zeroWindowEnd: zeroEnd }), ...serverErrors])];

  const save = async () => {
    if (errors.length > 0) return;
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("storage-control", { body: { action: "ems_settings", storageId: storage.id, ...settings } });
    setBusy(false);
    if (error || !data?.success) {
      setServerErrors(Array.isArray(data?.errors) ? data.errors : []);
      toast({ title: t("common.error"), description: Array.isArray(data?.errors) && data.errors.length ? data.errors.map((e: string) => t(`ems.err.${e}`)).join(" ") : (data?.error || error?.message || t("ems.saveFailed")), variant: "destructive" });
      return;
    }
    toast({ title: t("ems.saved") });
    qc.invalidateQueries({ queryKey: ["energy-storages"] });
    qc.invalidateQueries({ queryKey: ["location-grid-fuse", locationId] });
  };

  const isAuto = storage.control_mode === "zero_grid";
  const mode = isAuto ? storage.ems_last_mode ?? "idle" : null;
  const houseKw = fuseKw(settings.houseFuseA);
  const stationKw = fuseKw(settings.stationLimitA);
  const zeroSegments = form.hasBattery ? (zeroMode === "always" ? [[0, 1440] as [number, number]] : windowSegments(zeroStart, zeroEnd)) : [];
  const planSegments = settings.plan.enabled ? settings.plan.windows.filter((w) => w.start && w.end && w.start !== w.end).flatMap((w) => windowSegments(w.start, w.end)) : [];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base"><SlidersHorizontal className="h-4 w-4" />{t("ems.title")}</CardTitle>
          <div className="flex flex-wrap gap-2">
            {isAuto && storage.ems_vehicle_charging && <Badge variant="outline">{t("ems.vehicleCharging")}</Badge>}
            <Badge variant={mode && mode !== "idle" ? "default" : "secondary"}>{mode ? t(`ems.mode.${mode}`) : t("ems.mode.manual")}</Badge>
          </div>
        </div>
        <CardDescription>{t("ems.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {!isAuto && <p className="text-sm text-muted-foreground">{t("ems.onlyAuto")}</p>}

        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <div>
            <Label htmlFor="ems-battery">{t("ems.hasBattery")}</Label>
            <p className="text-xs text-muted-foreground">{t("ems.hasBatteryHint")}</p>
          </div>
          <Switch id="ems-battery" checked={form.hasBattery} onCheckedChange={(v) => set({ hasBattery: v })} disabled={!canEdit || busy} />
        </div>

        {/* Tagesübersicht */}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">{t("ems.dayTitle")}</h3>
          {form.hasBattery && <TimelineRow label={t("ems.day.zero")} segments={zeroSegments} className="bg-primary" now={now} />}
          {form.hasBattery && <TimelineRow label={t("ems.day.plan")} segments={planSegments} className="bg-chart-2" now={now} />}
          <div className="grid grid-cols-[7rem_1fr] gap-3 text-[10px] text-muted-foreground"><span /><div className="flex justify-between"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div></div>
          <p className="text-xs text-muted-foreground">
            {t("ems.day.active")}: <span className="font-medium text-foreground">{mode ? t(`ems.mode.${mode}`) : t("ems.mode.manual")}</span>
            {isAuto && storage.zero_last_state ? ` · ${t(`elmiCtl.state.${storage.zero_last_state}`)}` : ""}
            {form.pvSurplus ? ` · ${t("ems.day.pvOutside")}` : ""}
          </p>
        </section>

        {/* 1. Leistungsbegrenzung */}
        <section className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold">{t("ems.secLimit")}</h3>
            <p className="text-xs text-muted-foreground">{t("ems.limitHint")}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-3">
            <div><Label htmlFor="ems-house">{t("ems.houseFuse")}</Label>
              <Input id="ems-house" inputMode="decimal" value={form.houseFuseA} onChange={(e) => set({ houseFuseA: e.target.value })} disabled={!canEdit} placeholder="63" />
              <p className="text-xs text-muted-foreground mt-1">{houseKw !== null ? `≈ ${de(houseKw)} kW` : t("ems.required")}</p>
            </div>
            <div><Label htmlFor="ems-station">{t("ems.stationLimit")}</Label>
              <Input id="ems-station" inputMode="decimal" value={form.stationLimitA} onChange={(e) => set({ stationLimitA: e.target.value })} disabled={!canEdit} placeholder="63" />
              <p className="text-xs text-muted-foreground mt-1">{stationKw !== null ? `≈ ${de(stationKw)} kW` : t("ems.required")}</p>
            </div>
            <div><Label htmlFor="ems-margin">{t("ems.margin")}</Label>
              <Input id="ems-margin" inputMode="decimal" value={form.marginKw} onChange={(e) => set({ marginKw: e.target.value })} disabled={!canEdit} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{storage.zero_ref_meter_id ? t("ems.refMeterOk") : t("ems.refMeterMissing")}</p>
        </section>

        {/* 2. Ladeplan */}
        {form.hasBattery && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">{t("ems.secPlan")}</h3>
                <p className="text-xs text-muted-foreground">{form.pvSurplus ? t("ems.planLockedByPv") : t("ems.planHint")}</p>
              </div>
              <Switch checked={form.plan.enabled} onCheckedChange={(v) => setPlan({ enabled: v })} disabled={!canEdit || busy || (form.pvSurplus && !form.plan.enabled)} aria-label={t("ems.secPlan")} />
            </div>
            {form.plan.enabled && (
              <div className="space-y-3">
                {form.plan.windows.map((w, i) => (
                  <div key={i} className="flex flex-wrap items-end gap-3 rounded-md border p-3">
                    <div><Label htmlFor={`ems-from-${i}`}>{t("elmiCtl.from")}</Label><Input id={`ems-from-${i}`} type="time" value={w.start} onChange={(e) => setWindow(i, { start: e.target.value })} disabled={!canEdit} /></div>
                    <div><Label htmlFor={`ems-to-${i}`}>{t("elmiCtl.to")}</Label><Input id={`ems-to-${i}`} type="time" value={w.end} onChange={(e) => setWindow(i, { end: e.target.value })} disabled={!canEdit} /></div>
                    <div className="flex flex-wrap gap-1" role="group" aria-label={t("ems.days")}>
                      {DAYS.map((d) => {
                        const on = !w.days?.length || w.days.includes(d);
                        return (
                          <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} className="h-8 w-9 rounded-full px-0" aria-pressed={on} disabled={!canEdit}
                            onClick={() => {
                              const current = w.days?.length ? w.days : DAYS;
                              const next = current.includes(d) ? current.filter((x) => x !== d) : [...current, d].sort();
                              setWindow(i, { days: next.length === 7 || next.length === 0 ? [] : next });
                            }}>{t(`ems.day.${d}`)}</Button>
                        );
                      })}
                    </div>
                    {canEdit && <Button type="button" variant="ghost" size="icon" aria-label={t("ems.removeWindow")} onClick={() => setPlan({ windows: form.plan.windows.filter((_, x) => x !== i) })}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                ))}
                {canEdit && <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => setPlan({ windows: [...form.plan.windows, { start: "10:00", end: "14:00", days: [] }] })}><Plus className="h-4 w-4" />{t("ems.addWindow")}</Button>}
                <div className="grid md:grid-cols-3 gap-3">
                  <div><Label>{t("ems.powerMode")}</Label>
                    <Select value={form.plan.power_mode} onValueChange={(v) => setPlan({ power_mode: v === "max" ? "max" : "fixed" })} disabled={!canEdit}>
                      <SelectTrigger aria-label={t("ems.powerMode")}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="fixed">{t("ems.powerFixed")}</SelectItem>
                        <SelectItem value="max">{t("ems.powerMax")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  {form.plan.power_mode === "fixed" && (
                    <div><Label htmlFor="ems-power">{t("ems.powerKw")}</Label>
                      <Input id="ems-power" inputMode="decimal" value={form.powerKw} onChange={(e) => set({ powerKw: e.target.value })} disabled={!canEdit} placeholder={String(EMS_MIN_POWER_KW)} />
                    </div>
                  )}
                  <div><Label htmlFor="ems-target">{t("ems.targetSoc")}</Label>
                    <Input id="ems-target" inputMode="numeric" value={form.targetSoc} onChange={(e) => set({ targetSoc: e.target.value })} disabled={!canEdit} />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* 3. PV-Überschussladen */}
        <section className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">{t("ems.secPv")}</h3>
            <p className="text-xs text-muted-foreground">{settings.plan.enabled ? t("ems.pvLockedByPlan") : t(form.hasBattery ? "ems.pvHint" : "ems.pvHintNoBattery")}</p>
          </div>
          <Switch checked={form.pvSurplus} onCheckedChange={(v) => set({ pvSurplus: v })} disabled={!canEdit || busy || (settings.plan.enabled && !form.pvSurplus)} aria-label={t("ems.secPv")} />
        </section>

        {/* 4. Vorrang */}
        {form.hasBattery && (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t("ems.secPriority")}</h3>
            <div className="inline-flex rounded-full border p-0.5" role="group" aria-label={t("ems.secPriority")}>
              {(["storage", "vehicle"] as const).map((p) => (
                <Button key={p} type="button" size="sm" className="rounded-full" variant={form.priority === p ? "default" : "ghost"} aria-pressed={form.priority === p}
                  onClick={() => set({ priority: p })} disabled={!canEdit || busy}>{t(`ems.priority.${p}`)}</Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t(`ems.priorityHint.${form.priority}`)}</p>
          </section>
        )}

        {errors.length > 0 && (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="alert">
            <p className="flex items-center gap-1.5 font-medium text-destructive"><AlertTriangle className="h-4 w-4" />{t("ems.missing")}</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">{errors.map((e) => <li key={e}>{t(`ems.err.${e}`)}</li>)}</ul>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{t("ems.riskNote")}</p>
        {canEdit && <Button onClick={save} disabled={busy || errors.length > 0}>{t("ems.save")}</Button>}
      </CardContent>
    </Card>
  );
}
