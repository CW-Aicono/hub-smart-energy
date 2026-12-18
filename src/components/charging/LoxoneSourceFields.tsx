import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useLoxoneSensors } from "@/hooks/useLoxoneSensors";
import { isEnergyUnit, isPowerUnit } from "@/lib/loxoneChargePoint";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface LoxoneSourceValue {
  integrationId: string;
  powerSensorId: string;
  energySensorId: string;
  powerKind?: string;
  vehiclePowerSensorId?: string;
  vehicleStatusSensorId?: string;
  chargingValues?: string;
  connectedValues?: string;
  heartbeatAckSensorId?: string;
}

interface Props {
  tenantId: string | undefined;
  /** Nur Miniserver dieses Standorts anbieten (leer = alle des Tenants). */
  locationId?: string | null;
  value: LoxoneSourceValue;
  onChange: (value: LoxoneSourceValue, integrationLocationId?: string) => void;
  disabled?: boolean;
  /** Zusätzliche Zuordnungen (Fahrzeug, Heartbeat) anzeigen – in der Detailansicht der Station. */
  extended?: boolean;
  hideOptional?: boolean;
  /** Nur einen Teil anzeigen (Abfolge der Stations-Einrichtung); ohne Angabe alles. */
  only?: "miniserver" | "power" | "energy";
  /** Diese Werte kommen ohne Auswahl aus der Registertabelle des verknüpften Speichers. */
  auto?: { heartbeatAck: boolean; vehicleStatus: boolean; vehiclePower: boolean };
}

const AUTO = "__auto__";

/** Auswahl von Miniserver und Sensoren für Ladeleistung und Zählerstand. */
export default function LoxoneSourceFields({ tenantId, locationId, value, onChange, disabled, extended, auto, hideOptional, only }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);

  const show = (part: NonNullable<Props["only"]>) => !only || only === part;

  const { data: miniservers = [] } = useQuery({
    queryKey: ["tenant-loxone-miniservers", tenantId],
    enabled: !!tenantId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("location_integrations")
        .select("id, custom_name, location_id, integrations(name, type), locations!inner(name, tenant_id)")
        .eq("locations.tenant_id", tenantId!);
      if (error) throw error;
      return (data ?? []).filter((r: any) => String(r.integrations?.type ?? "").toLowerCase().includes("loxone")) as any[];
    },
  });
  const options = miniservers.filter((m) => !locationId || m.location_id === locationId || m.id === value.integrationId);

  const { data: sensors = [], isLoading } = useLoxoneSensors(value.integrationId || undefined, "loxone_miniserver");
  const powerSensors = sensors.filter((s) => isPowerUnit(s.unit));
  const energySensors = sensors.filter((s) => isEnergyUnit(s.unit) || isEnergyUnit(s.secondaryUnit));
  const label = (s: { name: string; room?: string; value?: string; unit?: string }) =>
    `${s.name}${s.room ? ` · ${s.room}` : ""}${s.value ? ` (${s.value} ${s.unit ?? ""})` : ""}`;

  return (
    <div className="space-y-3">
      {show("miniserver") && <div>
        <Label>{t("lxCp.miniserver")} *</Label>
        <Select
          value={value.integrationId}
          disabled={disabled}
          onValueChange={(id) => onChange(
            { integrationId: id, powerSensorId: "", energySensorId: "" },
            miniservers.find((m) => m.id === id)?.location_id,
          )}
        >
          <SelectTrigger><SelectValue placeholder={t("lxCp.chooseMiniserver")} /></SelectTrigger>
          <SelectContent>
            {options.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.custom_name || m.integrations?.name || "Loxone"} – {m.locations?.name}
              </SelectItem>
            ))}
            {options.length === 0 && <div className="px-3 py-2 text-sm text-muted-foreground">{t("lxCp.noMiniserver")}</div>}
          </SelectContent>
        </Select>
      </div>}

      {value.integrationId && (
        <div className="space-y-3">
          {show("power") && <div>
            <Label>{t("lxCp.powerSensor")}</Label>
            <Select value={value.powerSensorId} disabled={disabled} onValueChange={(id) => onChange({ ...value, powerSensorId: id })}>
              <SelectTrigger><SelectValue placeholder={t("lxCp.chooseSensor")} /></SelectTrigger>
              <SelectContent>
                {powerSensors.map((s) => <SelectItem key={s.id} value={s.id}>{label(s)}</SelectItem>)}
                {powerSensors.length === 0 && (
                  <div className="px-3 py-2 text-sm text-muted-foreground">{isLoading ? "…" : t("lxCp.noSensors")}</div>
                )}
              </SelectContent>
            </Select>
          </div>}
          {show("energy") && <div>
            <Label>{t("lxCp.energySensor")}</Label>
            <Select
              value={value.energySensorId || AUTO}
              disabled={disabled}
              onValueChange={(id) => onChange({ ...value, energySensorId: id === AUTO ? "" : id })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value={AUTO}>{t("lxCp.energyAuto")}</SelectItem>
                {energySensors.map((s) => <SelectItem key={s.id} value={s.id}>{label(s)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>}
          {extended && show("power") && (
            <>
              <div>
                <Label>{t("lxCp.powerKind")}</Label>
                <Select value={value.powerKind === "grid" ? "grid" : "charging"} disabled={disabled} onValueChange={(v) => onChange({ ...value, powerKind: v })}>
                  <SelectTrigger aria-label={t("lxCp.powerKind")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="charging">{t("lxCp.kindCharging")}</SelectItem>
                    <SelectItem value="grid">{t("lxCp.kindGrid")}</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">{t("lxCp.kindHint")}</p>
              </div>
              {!hideOptional && <>
              <div>
                <Label>{t("lxCp.vehiclePower")}</Label>
                <Select value={value.vehiclePowerSensorId || AUTO} disabled={disabled} onValueChange={(id) => onChange({ ...value, vehiclePowerSensorId: id === AUTO ? "" : id })}>
                  <SelectTrigger aria-label={t("lxCp.vehiclePower")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTO}>{t(auto?.vehiclePower ? "lxCp.autoFromRegisters" : "lxCp.notAssigned")}</SelectItem>
                    {powerSensors.map((s) => <SelectItem key={s.id} value={s.id}>{label(s)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {auto?.vehiclePower && !value.vehiclePowerSensorId && <p className="text-xs text-primary mt-1">{t("lxCp.autoHintPower")}</p>}
              </div>
              <div>
                <Label>{t("lxCp.vehicleStatus")}</Label>
                <Select value={value.vehicleStatusSensorId || AUTO} disabled={disabled} onValueChange={(id) => onChange({ ...value, vehicleStatusSensorId: id === AUTO ? "" : id })}>
                  <SelectTrigger aria-label={t("lxCp.vehicleStatus")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTO}>{t(auto?.vehicleStatus ? "lxCp.autoFromRegisters" : "lxCp.notAssigned")}</SelectItem>
                    {sensors.map((s) => <SelectItem key={s.id} value={s.id}>{label(s)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {auto?.vehicleStatus && !value.vehicleStatusSensorId && <p className="text-xs text-primary mt-1">{t("lxCp.autoHintStatus")}</p>}
                <p className="text-xs text-muted-foreground mt-1">{t("lxCp.vehicleStatusHint")}</p>
              </div>
              {value.vehicleStatusSensorId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="lx-charging-values">{t("lxCp.chargingValues")}</Label>
                    <Input id="lx-charging-values" value={value.chargingValues ?? ""} placeholder="3" disabled={disabled} onChange={(e) => onChange({ ...value, chargingValues: e.target.value })} />
                  </div>
                  <div>
                    <Label htmlFor="lx-connected-values">{t("lxCp.connectedValues")}</Label>
                    <Input id="lx-connected-values" value={value.connectedValues ?? ""} placeholder="2,4" disabled={disabled} onChange={(e) => onChange({ ...value, connectedValues: e.target.value })} />
                  </div>
                </div>
              )}
              <div>
                <Label>{t("lxCp.heartbeatAck")}</Label>
                <Select value={value.heartbeatAckSensorId || AUTO} disabled={disabled} onValueChange={(id) => onChange({ ...value, heartbeatAckSensorId: id === AUTO ? "" : id })}>
                  <SelectTrigger aria-label={t("lxCp.heartbeatAck")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUTO}>{t(auto?.heartbeatAck ? "lxCp.autoFromRegisters" : "lxCp.notAssigned")}</SelectItem>
                    {sensors.map((s) => <SelectItem key={s.id} value={s.id}>{label(s)}</SelectItem>)}
                  </SelectContent>
                </Select>
                {auto?.heartbeatAck && !value.heartbeatAckSensorId && <p className="text-xs text-primary mt-1">{t("lxCp.autoHintHeartbeat")}</p>}
                <p className="text-xs text-muted-foreground mt-1">{t("lxCp.heartbeatAckHint")}</p>
              </div>
              </>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
