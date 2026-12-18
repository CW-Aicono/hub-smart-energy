import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { useTranslation } from "@/hooks/useTranslation";
import { MIN_CHARGE_FLOOR_W, wToAmps } from "@/lib/chargingMode";

interface Props { value: number; onChange: (w: number) => void; disabled?: boolean }

/** Mindestleistung des PV-Ladens: nie unter 6 A dreiphasig, mit dem Wert in A daneben. */
export default function MinChargePowerInput({ value, onChange, disabled }: Props) {
  const { t } = useTranslation();
  const tooLow = value < MIN_CHARGE_FLOOR_W;
  return (
    <div className="space-y-1">
      <Label className="text-xs">{t("chargingMode.minPower" as any)}</Label>
      <div className="flex items-center gap-2">
        <Input type="number" value={value} onChange={(e) => onChange(Math.round(Number(e.target.value)))} min={MIN_CHARGE_FLOOR_W} step={100}
          className="h-8 text-xs" disabled={disabled} aria-invalid={tooLow} />
        <span className="text-xs text-muted-foreground whitespace-nowrap">≈ {wToAmps(Math.max(value, 0)).toLocaleString("de-DE")} A</span>
      </div>
      <p className={`text-[10px] ${tooLow ? "text-destructive" : "text-muted-foreground"}`}>
        {t((tooLow ? "chargingMode.minPowerTooLow" : "chargingMode.minPowerHint") as any)}
      </p>
    </div>
  );
}
