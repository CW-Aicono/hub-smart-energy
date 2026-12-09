import { useTranslation } from "@/hooks/useTranslation";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { EMS_MIN_POWER_KW, type ChargePlan, type ChargeWindow } from "../../../supabase/functions/_shared/storageEms";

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
  plan: ChargePlan;
  powerKw: string;
  targetSoc: string;
  pvSurplus: boolean;
  canEdit: boolean;
  busy: boolean;
  onPlan: (patch: Partial<ChargePlan>) => void;
  onPowerKw: (value: string) => void;
  onTargetSoc: (value: string) => void;
}

/** Ladeplan des Akkus: Zeitfenster je Wochentag, feste oder maximal verfügbare Leistung, Ziel-Ladestand. */
export function ChargePlanSection({ plan, powerKw, targetSoc, pvSurplus, canEdit, busy, onPlan, onPowerKw, onTargetSoc }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const setWindow = (index: number, patch: Partial<ChargeWindow>) =>
    onPlan({ windows: plan.windows.map((w, i) => (i === index ? { ...w, ...patch } : w)) });
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{t("ems.secPlan")}</h3>
          <p className="text-xs text-muted-foreground">{pvSurplus ? t("ems.planLockedByPv") : t("ems.planHint")}</p>
        </div>
        <Switch checked={plan.enabled} onCheckedChange={(v) => onPlan({ enabled: v })} disabled={!canEdit || busy || (pvSurplus && !plan.enabled)} aria-label={t("ems.secPlan")} />
      </div>
      {plan.enabled && (
        <div className="space-y-3">
          {plan.windows.map((w, i) => (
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
              {canEdit && <Button type="button" variant="ghost" size="icon" aria-label={t("ems.removeWindow")} onClick={() => onPlan({ windows: plan.windows.filter((_, x) => x !== i) })}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          ))}
          {canEdit && <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onPlan({ windows: [...plan.windows, { start: "10:00", end: "14:00", days: [] }] })}><Plus className="h-4 w-4" />{t("ems.addWindow")}</Button>}
          <div className="grid md:grid-cols-3 gap-3">
            <div><Label>{t("ems.powerMode")}</Label>
              <Select value={plan.power_mode} onValueChange={(v) => onPlan({ power_mode: v === "max" ? "max" : "fixed" })} disabled={!canEdit}>
                <SelectTrigger aria-label={t("ems.powerMode")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="fixed">{t("ems.powerFixed")}</SelectItem>
                  <SelectItem value="max">{t("ems.powerMax")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {plan.power_mode === "fixed" && (
              <div><Label htmlFor="ems-power">{t("ems.powerKw")}</Label>
                <Input id="ems-power" inputMode="decimal" value={powerKw} onChange={(e) => onPowerKw(e.target.value)} disabled={!canEdit} placeholder={String(EMS_MIN_POWER_KW)} />
              </div>
            )}
            <div><Label htmlFor="ems-target">{t("ems.targetSoc")}</Label>
              <Input id="ems-target" inputMode="numeric" value={targetSoc} onChange={(e) => onTargetSoc(e.target.value)} disabled={!canEdit} />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
