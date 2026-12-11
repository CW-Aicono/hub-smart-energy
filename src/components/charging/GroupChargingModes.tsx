import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "@/hooks/useTranslation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ChargingModePanel, { saveChargingMode, type ModeChargePoint, type ModeConnector } from "@/components/charging/ChargingModePanel";
import { availableChargingModes, CHARGING_MODES, type ChargingMode } from "@/lib/chargingMode";

interface Props { chargePoints: (ModeChargePoint & { name: string })[]; isAdmin: boolean }

/** Lademodi aller Ladepunkte einer Gruppe; öffentliche und über Modbus geregelte Ladepunkte sind ausgenommen. */
export default function GroupChargingModes({ chargePoints, isAdmin }: Props) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [all, setAll] = useState<ChargingMode>("pv_priority");
  const [busy, setBusy] = useState(false);
  const ids = chargePoints.map((cp) => cp.id);
  const queryKey = ["group-charging-modes", ...ids];
  const { data: connectors = [] } = useQuery({
    queryKey,
    enabled: ids.length > 0,
    queryFn: async () => {
      const { data, error } = await supabase.from("charge_point_connectors")
        .select("id, charge_point_id, connector_id, name, charging_mode").in("charge_point_id", ids).order("display_order");
      if (error) throw error;
      return (data ?? []) as unknown as (ModeConnector & { charge_point_id: string })[];
    },
  });
  if (chargePoints.length === 0) return null;

  const applyAll = async () => {
    setBusy(true);
    let changed = 0, skipped = 0;
    for (const cp of chargePoints) {
      const allowed = availableChargingModes(cp);
      const mine = connectors.filter((c) => c.charge_point_id === cp.id);
      if (cp.usage_type === "public" || !allowed.includes(all)) { skipped += mine.length; continue; }
      for (const c of mine) {
        if (c.charging_mode === all) continue;
        if (await saveChargingMode(c.id, cp.id, all)) skipped += 1; else changed += 1;
      }
    }
    setBusy(false);
    queryClient.invalidateQueries({ queryKey });
    toast({ title: t("chargingMode.saved" as any), description: `${changed.toLocaleString("de-DE")} ${t("chargingMode.changed" as any)}, ${skipped.toLocaleString("de-DE")} ${t("chargingMode.skipped" as any)}` });
  };

  return (
    <div className="space-y-3 border-t pt-3">
      <p className="text-sm font-medium">{t("chargingMode.title" as any)}</p>
      {chargePoints.map((cp) => {
        const excluded = cp.usage_type === "public" ? t("chargingMode.excludedPublic" as any)
          : availableChargingModes(cp).length === 0 ? t("chargingMode.excludedStation" as any) : null;
        return (
          <div key={cp.id} className="rounded-md border p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">{cp.name}</p>
              {excluded && <span className="text-xs text-muted-foreground">{excluded}</span>}
            </div>
            {!excluded && (
              <ChargingModePanel chargePoint={cp} connectors={connectors.filter((c) => c.charge_point_id === cp.id)} isAdmin={isAdmin} />
            )}
          </div>
        );
      })}
      {isAdmin && (
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={all} onValueChange={(v) => setAll(v as ChargingMode)}>
            <SelectTrigger className="h-8 w-48 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CHARGING_MODES.map((m) => <SelectItem key={m} value={m}>{t(`chargingMode.${m}` as any)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" onClick={applyAll} disabled={busy}>{t("chargingMode.setAll" as any)}</Button>
        </div>
      )}
    </div>
  );
}
