import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Info } from "lucide-react";
import { availableChargingModes, CHARGING_MODES, type ChargingMode } from "@/lib/chargingMode";

export interface ModeChargePoint {
  id: string;
  usage_type?: string | null;
  supports_charging_profile?: boolean | null;
  data_source?: string | null;
  controlled_by_charge_point_id?: string | null;
}
export interface ModeConnector { id: string; connector_id: number; name: string | null; charging_mode?: string | null }

const ERROR_KEYS: Record<string, string> = {
  charging_mode_public_immediate_only: "chargingMode.errPublic",
  charging_mode_needs_charging_profile: "chargingMode.errNoProfile",
  charging_mode_station_controlled: "chargingMode.errStation",
  forbidden: "chargingMode.errForbidden",
};
export const chargingModeErrorKey = (message: string | undefined) =>
  Object.entries(ERROR_KEYS).find(([code]) => (message ?? "").includes(code))?.[1] ?? "chargingMode.errGeneric";

/** Lademodus speichern (die Datenbank prüft die Regeln) und den Regler für diesen Ladepunkt sofort laufen lassen. */
export async function saveChargingMode(connectorId: string, chargePointId: string, mode: ChargingMode) {
  const { error } = await supabase.rpc("set_connector_charging_mode" as any, { p_connector_id: connectorId, p_mode: mode } as any);
  if (error) return error.message;
  await supabase.functions.invoke("charging-mode-run", { body: { chargePointId } }).catch(() => null);
  return null;
}

interface Props { chargePoint: ModeChargePoint; connectors: ModeConnector[]; isAdmin: boolean; slowSamples?: boolean }

/** Lademodus je Anschluss: Sofortladen, PV-Überschuss, Min + PV. Über Modbus geregelte Stationen zeigen nichts. */
export default function ChargingModePanel({ chargePoint, connectors, isAdmin, slowSamples = false }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const allowed = availableChargingModes(chargePoint);
  if (allowed.length === 0 || connectors.length === 0) return null;
  const isPublic = chargePoint.usage_type === "public";

  const change = async (c: ModeConnector, mode: ChargingMode) => {
    setBusy(c.id);
    const err = await saveChargingMode(c.id, chargePoint.id, mode);
    setBusy(null);
    queryClient.invalidateQueries({ queryKey: ["charge-point-connectors", chargePoint.id] });
    if (err) toast({ title: t("chargingMode.saveFailed" as any), description: t(chargingModeErrorKey(err) as any), variant: "destructive" });
    else toast({ title: t("chargingMode.saved" as any) });
  };

  return (
    <div className="space-y-3">
      {connectors.map((c) => (
        <div key={c.id} className="flex items-center justify-between gap-3">
          <span className="text-sm">{c.name || `${t("chargingMode.connector" as any)} ${c.connector_id}`}</span>
          <Select value={(c.charging_mode as ChargingMode) ?? "immediate"} onValueChange={(v) => change(c, v as ChargingMode)}
            disabled={!isAdmin || isPublic || busy === c.id}>
            <SelectTrigger className="h-8 w-48 text-xs" aria-label={t("chargingMode.title" as any)}><SelectValue /></SelectTrigger>
            <SelectContent>
              {CHARGING_MODES.map((m) => (
                <SelectItem key={m} value={m} disabled={!allowed.includes(m)}>{t(`chargingMode.${m}` as any)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">{t("chargingMode.explain" as any)}</p>
      {isPublic && <Hint text={t("chargingMode.publicHint" as any)} />}
      {!isPublic && chargePoint.supports_charging_profile === false && <Hint text={t("chargingMode.noProfileHint" as any)} />}
      {!isPublic && slowSamples && <Hint text={t("chargingMode.slowSamplesHint" as any)} />}
    </div>
  );
}

function Hint({ text }: { text: string }) {
  return (
    <Alert className="py-2">
      <Info className="h-3.5 w-3.5" />
      <AlertDescription className="text-xs">{text}</AlertDescription>
    </Alert>
  );
}
