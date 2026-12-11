import type React from "react";
import { needsHouseMeter } from "../../../supabase/functions/_shared/staticLimit";
import { useTranslation } from "@/hooks/useTranslation";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { newFormWindow, scheduleDayRows, type FormSchedule, type FormWindow } from "@/lib/stationEnergySetup";
import {
  BATTERY_WINDOW_MODES, EMS_MAX_WINDOWS, EMS_MIN_POWER_KW, STATION_ONLY_MODES, type EmsSchedule, type ScheduleMode,
} from "../../../supabase/functions/_shared/storageEms";

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Aktuelle Uhrzeit in Europe/Berlin als Minuten seit Mitternacht. */
export const berlinNowMinutes = () => {
  const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":").map(Number);
  return h * 60 + m;
};

/** Eine Zeile der Tagesübersicht: Zeitfenster als Balken über 24 Stunden. */
export function TimelineRow({ label, segments, className, now, style }: { label: string; segments: Array<[number, number]>; className: string; now?: number | null; style?: React.CSSProperties }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] items-center gap-3">
      <span className="text-xs text-muted-foreground truncate">{label}</span>
      <div className="relative h-3 rounded-full bg-muted overflow-hidden">
        {segments.map(([from, to], i) => (
          <div key={i} className={`absolute inset-y-0 ${className}`} style={{ left: `${(from / 1440) * 100}%`, width: `${((to - from) / 1440) * 100}%`, ...style }} />
        ))}
        {now != null && <div className="absolute inset-y-0 w-0.5 bg-foreground" style={{ left: `${(now / 1440) * 100}%` }} />}
      </div>
    </div>
  );
}

/** Farbe je Betriebsart – gleich in Tages- und Wochenübersicht. */
export const MODE_COLORS: Record<ScheduleMode, string> = {
  zero_grid: "bg-primary", pv_zero_grid: "bg-primary", grid_charge: "bg-chart-2", pv_surplus: "bg-chart-3", grid_max: "bg-chart-2", idle: "",
};
/** „Nullregelung nur mit PV-Strom“: Farbe der Nullregelung mit hellen Streifen. */
const PV_ZERO_STRIPES = { backgroundImage: "repeating-linear-gradient(135deg, hsl(var(--background) / 0.6) 0 3px, transparent 3px 8px)" };
export const modeStyle = (mode: ScheduleMode) => (mode === "pv_zero_grid" ? PV_ZERO_STRIPES : undefined);
const IDLE_HATCH = { backgroundImage: "repeating-linear-gradient(135deg, hsl(var(--muted-foreground) / 0.35) 0 2px, transparent 2px 7px)" };

/** Stunden ohne Betriebsart („Ruhe“) je Wochentag. */
export function idleHoursByDay(schedule: EmsSchedule): number[] {
  return DAYS.map((d) => (scheduleDayRows(schedule, d).idle ?? []).reduce((sum, [from, to]) => sum + (to - from), 0) / 60);
}

/**
 * Wochenübersicht: sieben Säulen (Mo–So) über 0–24 Uhr. Jede Betriebsart hat ihre Farbe, „Ruhe“ ist schraffiert,
 * damit nicht eingestellte Zeiten auffallen. Ein Klick auf eine Säule wählt den Tag der Tagesübersicht.
 */
export function WeekOverview({ schedule, modes, today, selected, now, onSelect }: {
  schedule: EmsSchedule; modes: ScheduleMode[]; today: number; selected: number; now: number; onSelect: (day: number) => void;
}) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const hours = (h: number) => h.toLocaleString("de-DE", { maximumFractionDigits: 1 });
  const idle = idleHoursByDay(schedule);
  const showIdle = idle.some((h) => h > 0);
  return (
    <section className="space-y-2" data-testid="week-overview">
      <h3 className="text-sm font-semibold">{t("ems.weekTitle")}</h3>
      <p className="text-xs text-muted-foreground">{t("ems.weekHint")}</p>
      <div className="grid grid-cols-[2rem_1fr] gap-2">
        <div className="relative h-56 text-[10px] text-muted-foreground" aria-hidden="true">
          {[0, 6, 12, 18, 24].map((h) => <span key={h} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(h / 24) * 100}%` }}>{h}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {DAYS.map((d) => {
            const rows = scheduleDayRows(schedule, d);
            return (
              <button key={d} type="button" data-day={d} aria-pressed={selected === d}
                aria-label={`${t(`ems.dayLong.${d}`)}${d === today ? ` (${t("ems.today")})` : ""}${idle[d - 1] > 0 ? `, ${hours(idle[d - 1])} h ${t("ems.idleShort")}` : ""}`}
                onClick={() => onSelect(d)}
                className={`relative h-56 overflow-hidden rounded-md border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected === d ? "ring-2 ring-primary" : ""}`}>
                {(Object.keys(rows) as ScheduleMode[]).flatMap((mode) => (rows[mode] ?? []).map(([from, to]) => (
                  <span key={`${mode}-${from}`} data-mode={mode} className={`absolute inset-x-0 ${MODE_COLORS[mode]}`}
                    style={{ bottom: `${(from / 1440) * 100}%`, height: `${((to - from) / 1440) * 100}%`, ...(mode === "idle" ? IDLE_HATCH : modeStyle(mode)) }} />
                )))}
                {d === today && <span className="absolute inset-x-0 h-0.5 bg-foreground" style={{ bottom: `${(now / 1440) * 100}%` }} />}
              </button>
            );
          })}
        </div>
        <span />
        <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-xs">
          {DAYS.map((d) => <span key={d} className={d === selected ? "font-semibold text-foreground" : "text-muted-foreground"}>{t(`ems.day.${d}`)}{d === today && <span className="block text-[10px] font-normal text-muted-foreground">{t("ems.today")}</span>}</span>)}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {modes.map((m) => <span key={m} className="inline-flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${MODE_COLORS[m]}`} style={modeStyle(m)} />{t(`ems.sched.${m}`)}</span>)}
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm border bg-muted" style={IDLE_HATCH} />{t("ems.sched.idle")}</span>
      </div>
      {showIdle && (
        <p className="text-xs text-muted-foreground" data-testid="week-idle">
          {t("ems.weekIdle")}: {DAYS.filter((d) => idle[d - 1] > 0).map((d) => `${t(`ems.day.${d}`)} ${hours(idle[d - 1])} h`).join(" · ")}
        </p>
      )}
    </section>
  );
}

interface Props {
  /** Mindestleistung der Station in kW – kleinste feste Ladeleistung eines Fensters. */
  minKw?: number;
  schedule: FormSchedule;
  hasBattery: boolean;
  canEdit: boolean;
  onChange: (schedule: FormSchedule) => void;
  /** PV-Konto eingeschaltet: nur dann ist „Nullregelung nur mit PV-Strom“ wählbar. */
  pvCredit?: boolean;
  /** Statisches Lastmanagement: Betriebsarten, die einen Messwert am Hausanschluss brauchen, sind ausgegraut. */
  staticLoad?: boolean;
}

/**
 * Wochenplan: Grundeinstellung und Zeitfenster. Jede Zeile hat Uhrzeit, Wochentage und direkt dahinter die Betriebsart;
 * bei „Batterie laden“ stehen Ladestrategie und Ziel-Ladestand in derselben Zeile.
 */
export function WeekScheduleSection({ schedule, hasBattery, canEdit, onChange, minKw = EMS_MIN_POWER_KW, pvCredit = false, staticLoad = false }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  // „Nullregelung nur mit PV-Strom“ nur mit PV-Konto – ein Fenster, das sie schon nutzt, behält die Auswahl.
  const baseModes: ScheduleMode[] = hasBattery ? BATTERY_WINDOW_MODES : STATION_ONLY_MODES;
  const modesFor = (current: ScheduleMode) => baseModes.filter((m) => m !== "pv_zero_grid" || pvCredit || current === "pv_zero_grid");
  const blocked = (m: ScheduleMode) => staticLoad && needsHouseMeter(m);
  const setWindow = (index: number, patch: Partial<FormWindow>) =>
    onChange({ ...schedule, windows: schedule.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)) });
  return (
    <section className="space-y-3" data-testid="week-schedule">
      <div>
        <h3 className="text-sm font-semibold">{t("ems.secSchedule")}</h3>
        <p className="text-xs text-muted-foreground">{t(hasBattery ? "ems.scheduleHint" : "ems.scheduleHintNoBattery")}</p>
      </div>
      {/* Mit Speicher gilt außerhalb der Zeitfenster immer „Ruhe“; die Wahl bleibt nur für Stationen ohne Speicher. */}
      {!hasBattery && (
        <div className="max-w-sm">
          <Label>{t("ems.defaultMode")}</Label>
          <Select value={schedule.default_mode} onValueChange={(v) => onChange({ ...schedule, default_mode: v as ScheduleMode })} disabled={!canEdit}>
            <SelectTrigger aria-label={t("ems.defaultMode")}><SelectValue /></SelectTrigger>
            <SelectContent>{STATION_ONLY_MODES.map((m) => <SelectItem key={m} value={m} disabled={blocked(m)}>{t(`ems.sched.${m}`)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      {hasBattery && schedule.default_mode !== "idle" && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="status" data-testid="legacy-default-hint">
          {t("ems.legacyDefault").replace("{mode}", t(`ems.sched.${schedule.default_mode}`))}
        </p>
      )}
      {staticLoad && <p className="text-xs text-muted-foreground" data-testid="static-modes-hint">{t("ems.staticModesHint")}</p>}
      {schedule.windows.length === 0 && <p className="text-xs text-muted-foreground">{t(hasBattery ? "ems.noWindowsIdle" : "ems.noWindows")}</p>}
      {schedule.windows.map((w, i) => (
        <div key={i} className="flex flex-wrap items-end gap-3 rounded-md border p-3" data-testid="schedule-window">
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
          <div className="w-56"><Label>{t("ems.windowMode")}</Label>
            <Select value={w.mode} onValueChange={(v) => setWindow(i, { mode: v as ScheduleMode })} disabled={!canEdit}>
              <SelectTrigger aria-label={`${t("ems.windowMode")} ${i + 1}`}><SelectValue /></SelectTrigger>
              <SelectContent>{modesFor(w.mode).map((m) => <SelectItem key={m} value={m} disabled={blocked(m)}>{t(`ems.sched.${m}`)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {w.mode === "grid_charge" && (<>
            <div className="w-56"><Label>{t("ems.strategy")}</Label>
              <Select value={w.power_mode} onValueChange={(v) => setWindow(i, { power_mode: v === "max" ? "max" : "fixed" })} disabled={!canEdit}>
                <SelectTrigger aria-label={`${t("ems.strategy")} ${i + 1}`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">{t("ems.powerFixed")}</SelectItem>
                  <SelectItem value="max">{t("ems.powerMax")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {w.power_mode === "fixed" && (
              <div className="w-40"><Label htmlFor={`ems-power-${i}`}>{t("ems.powerKw").replace("{min}", minKw.toLocaleString("de-DE"))}</Label>
                <Input id={`ems-power-${i}`} inputMode="decimal" value={w.power_kw} onChange={(e) => setWindow(i, { power_kw: e.target.value })} disabled={!canEdit} placeholder={minKw.toLocaleString("de-DE")} />
              </div>
            )}
            <div className="w-32"><Label htmlFor={`ems-target-${i}`}>{t("ems.targetSoc")}</Label>
              <Input id={`ems-target-${i}`} inputMode="numeric" value={w.target_soc_pct} onChange={(e) => setWindow(i, { target_soc_pct: e.target.value })} disabled={!canEdit} />
            </div>
          </>)}
          {canEdit && <Button type="button" variant="ghost" size="icon" aria-label={t("ems.removeWindow")} onClick={() => onChange({ ...schedule, windows: schedule.windows.filter((_, x) => x !== i) })}><Trash2 className="h-4 w-4" /></Button>}
        </div>
      ))}
      {canEdit && schedule.windows.length < EMS_MAX_WINDOWS && (
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onChange({ ...schedule, windows: [...schedule.windows, newFormWindow(hasBattery)] })}>
          <Plus className="h-4 w-4" />{t("ems.addWindow")}
        </Button>
      )}
    </section>
  );
}
