import { AlertTriangle } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useTranslation } from "@/hooks/useTranslation";
import {
  evaluatePhases, housePhasesFromSensors, marginA, PHASES, type HouseMeasureMode, type PhaseBindingKey,
} from "../../../supabase/functions/_shared/phaseLimit";
import { housePhaseBindings, type StationSetupForm } from "@/lib/stationEnergySetup";

const NONE = "__none__";
const num = (v: number | null | undefined, digits = 1) =>
  v === null || v === undefined ? "–" : Number(v).toLocaleString("de-DE", { maximumFractionDigits: digits });

interface Props {
  form: Pick<StationSetupForm, "houseMeasureMode" | "housePhase" | "registerBindings">;
  onChange: (patch: Partial<Pick<StationSetupForm, "houseMeasureMode" | "housePhase">>) => void;
  sensors: any[];
  canEdit: boolean;
  houseFuseA: number | null;
  marginKw: number;
  /** Gesamtleistung am Hausanschluss aus dem Referenzzähler; null = kein aktueller Wert. */
  gridKw: number | null;
  /** Stationsleistung mit Vorzeichen (1070/1072), sonst letzter Sollwert. */
  stationKw: number;
}

const ROWS: Array<{ prefix: "p" | "i" | "u"; label: string; units: string[] }> = [
  { prefix: "p", label: "stSetup.phase.power", units: ["w", "kw"] },
  { prefix: "i", label: "stSetup.phase.current", units: ["a"] },
  { prefix: "u", label: "stSetup.phase.voltage", units: ["v"] },
];

/**
 * Messung am Hausanschluss: Umschalter Gesamtleistung / Einzelphasen, Zuordnung der Miniserver-Werte je Phase
 * und Anzeige der aktuellen Belastung. Gerechnet wird mit derselben Funktion wie im Regler (phaseLimit.ts).
 */
export default function HousePhaseSection({ form, onChange, sensors, canEdit, houseFuseA, marginKw, gridKw, stationKw }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const mode = form.houseMeasureMode;
  const setMode = (m: HouseMeasureMode) => onChange({ houseMeasureMode: m });
  const bind = (key: PhaseBindingKey, id: string) => onChange({ housePhase: { ...form.housePhase, [key]: id } });

  const reserveA = marginA(marginKw);
  const limitA = houseFuseA !== null && houseFuseA > 0 ? houseFuseA - reserveA : null;
  const readings = housePhasesFromSensors(housePhaseBindings(form), form.registerBindings, sensors);
  const live = evaluatePhases({ houseFuseA, marginKw, phases: readings, gridKw, stationKw });
  const stationA = PHASES.map((n) => {
    const s = sensors.find((x) => x.id === form.registerBindings[`phase${n}_current_a`]);
    return s && Number.isFinite(Number(s.rawValue)) ? Number(s.rawValue) : null;
  });
  // Sensoren mit passender Einheit zuerst; ohne Einheit im Miniserver bleiben alle wählbar.
  const options = (units: string[]) => [...sensors].sort((a, b) =>
    Number(units.includes(String(b.unit ?? "").trim().toLowerCase())) - Number(units.includes(String(a.unit ?? "").trim().toLowerCase())));

  return (
    <section className="space-y-3" data-testid="house-phase-section">
      <div>
        <Label>{t("stSetup.houseMeasure")}</Label>
        <div className="mt-1 inline-flex flex-wrap rounded-full border p-0.5" role="group" aria-label={t("stSetup.houseMeasure")}>
          {(["total", "phase"] as const).map((m) => (
            <Button key={m} type="button" size="sm" className="rounded-full" variant={mode === m ? "default" : "ghost"} aria-pressed={mode === m}
              onClick={() => setMode(m)} disabled={!canEdit}>{t(`stSetup.houseMeasure.${m}`)}</Button>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{t("stSetup.houseMeasureHint")}</p>
      </div>

      {mode === "phase" && (
        <>
          <div className="space-y-3">
            {ROWS.map((row) => (
              <div key={row.prefix}>
                <p className="text-xs font-medium">{t(row.label)}</p>
                <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PHASES.map((n) => {
                    const key = `${row.prefix}_l${n}` as PhaseBindingKey;
                    const aria = `${t(row.label)} L${n}`;
                    return (
                      <Select key={key} value={form.housePhase[key] || NONE} onValueChange={(v) => bind(key, v === NONE ? "" : v)} disabled={!canEdit}>
                        <SelectTrigger aria-label={aria}><span className="mr-2 text-xs text-muted-foreground">L{n}</span><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>{t("elmiCtl.notAssigned")}</SelectItem>
                          {options(row.units).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}{x.unit ? ` (${x.unit})` : ""}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    );
                  })}
                </div>
              </div>
            ))}
            <p className="text-xs text-muted-foreground">{t("stSetup.phasePowerHint")}</p>
          </div>

          <p className="text-xs text-muted-foreground">
            {t("stSetup.phaseReserve").replace("{kw}", num(marginKw)).replace("{a}", num(reserveA))}
            {limitA !== null && ` · ${t("stSetup.phaseLimit").replace("{a}", num(limitA))}`}
          </p>

          <div className="space-y-2" data-testid="house-phase-live">
            <p className="text-xs font-medium">{t("stSetup.phaseLive")}</p>
            {live.status === "missing" ? <p className="text-xs text-muted-foreground">{t("stSetup.phaseNoValues")}</p> : PHASES.map((n, k) => {
              const a = live.loadA[k];
              const share = a !== null && houseFuseA ? Math.min(100, Math.max(0, Math.abs(a) / houseFuseA * 100)) : 0;
              const over = a !== null && limitA !== null && Math.abs(a) > limitA;
              return (
                <div key={n} className="grid grid-cols-[2rem_1fr] items-center gap-2 text-xs">
                  <span className="font-medium">L{n}</span>
                  <div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label={`L${n}`} aria-valuenow={Math.round(share)} aria-valuemin={0} aria-valuemax={100}>
                      <div className={`h-full rounded-full ${over ? "bg-destructive" : "bg-primary"}`} style={{ width: `${share}%` }} />
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {num(live.powerKw[k], 2)} kW · {num(a)} A · {num(live.voltageV[k], 0)} V · {t("stSetup.phaseUsage")} {num(share, 0)} %
                      {stationA[k] !== null && ` · ${t("stSetup.phaseStation")} ${num(stationA[k])} A`}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {live.status === "mismatch" && (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm" role="alert" data-testid="house-phase-mismatch">
              <AlertTriangle className="mr-1 inline h-4 w-4 text-destructive" />
              {t("stSetup.phaseMismatch").replace("{sum}", num(live.sumKw, 2)).replace("{total}", num(gridKw, 2))}
            </p>
          )}
          <p className="text-xs text-muted-foreground">{t("stSetup.phaseNote")}</p>
        </>
      )}
    </section>
  );
}
