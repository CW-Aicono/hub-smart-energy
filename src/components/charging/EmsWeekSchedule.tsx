import { useTranslation } from "@/hooks/useTranslation";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { newFormWindow, type FormSchedule, type FormWindow } from "@/lib/stationEnergySetup";
import {
  BATTERY_DEFAULT_MODES, BATTERY_WINDOW_MODES, EMS_MAX_WINDOWS, EMS_MIN_POWER_KW, STATION_ONLY_MODES, type ScheduleMode,
} from "../../../supabase/functions/_shared/storageEms";

const DAYS = [1, 2, 3, 4, 5, 6, 7];

/** Aktuelle Uhrzeit in Europe/Berlin als Minuten seit Mitternacht. */
export const berlinNowMinutes = () => {
  const [h, m] = new Date().toLocaleTimeString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).split(":").map(Number);
  return h * 60 + m;
};

/** Eine Zeile der Tagesübersicht: Zeitfenster als Balken über 24 Stunden. */
export function TimelineRow({ label, segments, className, now }: { label: string; segments: Array<[number, number]>; className: string; now: number }) {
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

interface Props {
  schedule: FormSchedule;
  hasBattery: boolean;
  canEdit: boolean;
  onChange: (schedule: FormSchedule) => void;
}

/**
 * Wochenplan: Grundeinstellung und Zeitfenster. Jede Zeile hat Uhrzeit, Wochentage und direkt dahinter die Betriebsart;
 * bei „Batterie laden“ stehen Ladestrategie und Ziel-Ladestand in derselben Zeile.
 */
export function WeekScheduleSection({ schedule, hasBattery, canEdit, onChange }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const windowModes: ScheduleMode[] = hasBattery ? BATTERY_WINDOW_MODES : STATION_ONLY_MODES;
  const defaultModes: ScheduleMode[] = hasBattery ? BATTERY_DEFAULT_MODES : STATION_ONLY_MODES;
  const setWindow = (index: number, patch: Partial<FormWindow>) =>
    onChange({ ...schedule, windows: schedule.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)) });
  return (
    <section className="space-y-3" data-testid="week-schedule">
      <div>
        <h3 className="text-sm font-semibold">{t("ems.secSchedule")}</h3>
        <p className="text-xs text-muted-foreground">{t(hasBattery ? "ems.scheduleHint" : "ems.scheduleHintNoBattery")}</p>
      </div>
      <div className="max-w-sm">
        <Label>{t("ems.defaultMode")}</Label>
        <Select value={schedule.default_mode} onValueChange={(v) => onChange({ ...schedule, default_mode: v as ScheduleMode })} disabled={!canEdit}>
          <SelectTrigger aria-label={t("ems.defaultMode")}><SelectValue /></SelectTrigger>
          <SelectContent>{defaultModes.map((m) => <SelectItem key={m} value={m}>{t(`ems.sched.${m}`)}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      {schedule.windows.length === 0 && <p className="text-xs text-muted-foreground">{t("ems.noWindows")}</p>}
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
              <SelectContent>{windowModes.map((m) => <SelectItem key={m} value={m}>{t(`ems.sched.${m}`)}</SelectItem>)}</SelectContent>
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
              <div className="w-40"><Label htmlFor={`ems-power-${i}`}>{t("ems.powerKw")}</Label>
                <Input id={`ems-power-${i}`} inputMode="decimal" value={w.power_kw} onChange={(e) => setWindow(i, { power_kw: e.target.value })} disabled={!canEdit} placeholder={String(EMS_MIN_POWER_KW)} />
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
