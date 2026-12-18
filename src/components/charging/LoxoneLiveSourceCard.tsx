import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { isElmiStorage } from "../../../supabase/functions/_shared/elmiRegisterSettings";
import { resolveLoxoneSources, type LoxoneChargePointLive } from "@/lib/loxoneChargePoint";
import { useLinkedStorages } from "@/hooks/useLoxoneChargePointLive";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Activity } from "lucide-react";
import LoxoneSourceFields, { type LoxoneSourceValue } from "./LoxoneSourceFields";

interface Props {
  chargePoint: {
    id: string; tenant_id: string; location_id?: string | null;
    data_source?: string | null; loxone_integration_id?: string | null; loxone_bindings?: any;
  };
  live: LoxoneChargePointLive | undefined;
  canEdit: boolean;
}

const num = (v: number | null, digits: number) =>
  v === null ? "—" : v.toLocaleString("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Aktuelle Werte einer über Loxone angebundenen Station (nur Anzeige). */
export function LoxoneLiveValues({ live }: { live: LoxoneChargePointLive | undefined }) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const connectorValues = Object.values(live?.connectors ?? {});
  const connectorTotal = connectorValues.length && connectorValues.every((c) => c.powerKw !== null) ? connectorValues.reduce((sum, c) => sum + (c.powerKw ?? 0), 0) : null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{t("lxCp.power")}</p>
        <p className="text-2xl font-bold">{num(live?.powerKw ?? connectorTotal, 1)} kW</p>
        {live?.gridKw != null && (
          <p className="text-xs text-muted-foreground">{t("lxCp.gridPower")}: {num(live.gridKw, 1)} kW</p>
        )}
        {live?.heartbeatOk === false && <p className="text-xs text-destructive">{t("lxCp.heartbeatMissing")}</p>}
      </div>
      <div>
        <p className="text-sm text-muted-foreground">{t("lxCp.energy")}</p>
        <p className="text-2xl font-bold">{num(live?.energyKwh ?? null, 1)} kWh</p>
        {live?.deliveryKwh != null && (
          <p className="text-xs text-muted-foreground">{t("lxCp.energyDelivery")}: {num(live.deliveryKwh, 1)} kWh</p>
        )}
      </div>
      <div>
        <p className="text-sm text-muted-foreground">{t("lxCp.updated")}</p>
        <p className="text-sm font-medium mt-2">
          {live?.updatedAt ? new Date(live.updatedAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) : "—"}
        </p>
      </div>
    </div>
  );
}

/** Datenquelle der Ladestation: OCPP oder Sensoren des Loxone Miniservers. */
export default function LoxoneLiveSourceCard({ chargePoint: cp, live, canEdit }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const qc = useQueryClient();
  const [source, setSource] = useState(cp.data_source === "loxone" ? "loxone" : "ocpp");
  const [value, setValue] = useState<LoxoneSourceValue>({ integrationId: "", powerSensorId: "", energySensorId: "" });
  const [busy, setBusy] = useState(false);
  const linkedStorage = useLinkedStorages([cp.id]).get(cp.id) ?? null;
  // Ohne eigene Auswahl gelten die Zuordnungen der Registertabelle des verknüpften Speichers.
  const auto = resolveLoxoneSources({}, linkedStorage, value.integrationId || null).auto;

  useEffect(() => {
    setSource(cp.data_source === "loxone" ? "loxone" : "ocpp");
    setValue({
      integrationId: cp.loxone_integration_id ?? "",
      powerSensorId: cp.loxone_bindings?.power_sensor_id ?? "",
      energySensorId: cp.loxone_bindings?.energy_sensor_id ?? "",
      powerKind: cp.loxone_bindings?.power_kind ?? "charging",
      vehiclePowerSensorId: cp.loxone_bindings?.vehicle_power_sensor_id ?? "",
      vehicleStatusSensorId: cp.loxone_bindings?.vehicle_status_sensor_id ?? "",
      chargingValues: cp.loxone_bindings?.charging_values ?? "",
      connectedValues: cp.loxone_bindings?.connected_values ?? "",
      heartbeatAckSensorId: cp.loxone_bindings?.heartbeat_ack_sensor_id ?? "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp.id, cp.data_source, cp.loxone_integration_id, JSON.stringify(cp.loxone_bindings ?? {})]);

  if (!canEdit && cp.data_source !== "loxone") return null;

  const save = async () => {
    if (source === "loxone" && !value.integrationId) {
      toast({ title: t("modbusW.requiredLoxone"), variant: "destructive" });
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("charge_points").update({
      data_source: source,
      loxone_integration_id: value.integrationId || null,
      loxone_bindings: {
        ...(value.powerSensorId ? { power_sensor_id: value.powerSensorId } : {}),
        ...(value.energySensorId ? { energy_sensor_id: value.energySensorId } : {}),
        ...(value.powerKind === "grid" ? { power_kind: "grid" } : {}),
        ...(value.vehiclePowerSensorId ? { vehicle_power_sensor_id: value.vehiclePowerSensorId } : {}),
        ...(value.vehicleStatusSensorId ? { vehicle_status_sensor_id: value.vehicleStatusSensorId } : {}),
        ...(value.vehicleStatusSensorId && value.chargingValues?.trim() ? { charging_values: value.chargingValues.trim().slice(0, 100) } : {}),
        ...(value.vehicleStatusSensorId && value.connectedValues?.trim() ? { connected_values: value.connectedValues.trim().slice(0, 100) } : {}),
        ...(value.heartbeatAckSensorId ? { heartbeat_ack_sensor_id: value.heartbeatAckSensorId } : {}),
      },
    } as any).eq("id", cp.id).eq("tenant_id", cp.tenant_id);
    setBusy(false);
    if (error) {
      toast({ title: t("common.error"), description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: t("lxCp.saved") });
    qc.invalidateQueries({ queryKey: ["charge-points"] });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Activity className="h-4 w-4" />{t("lxCp.title")}</CardTitle>
        <CardDescription>{t("lxCp.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {cp.data_source === "loxone" && <LoxoneLiveValues live={live} />}
        {canEdit && (
          <>
            <div className="max-w-sm">
              <Label>{t("lxCp.source")}</Label>
              <Select value={source} onValueChange={setSource}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ocpp">{t("lxCp.sourceOcpp")}</SelectItem>
                  <SelectItem value="loxone">{t("lxCp.sourceLoxone")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {source === "loxone" && (
              <>
                <LoxoneSourceFields tenantId={cp.tenant_id} locationId={cp.location_id} value={value} onChange={(v) => setValue(v)} extended hideOptional={isElmiStorage(linkedStorage)} auto={auto} />
                <p className="text-xs text-muted-foreground">{t("lxCp.stationHint")}</p>
              </>
            )}
            <Button onClick={save} disabled={busy}>{t("lxCp.save")}</Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
