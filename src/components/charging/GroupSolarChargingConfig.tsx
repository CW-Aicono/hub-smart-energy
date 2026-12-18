import { useState, useEffect, useMemo } from "react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, ExternalLink, Save, Sun } from "lucide-react";
import { useSolarChargingConfig } from "@/hooks/useSolarChargingConfig";
import { useMeters } from "@/hooks/useMeters";
import { useChargePoints } from "@/hooks/useChargePoints";
import { useLocations } from "@/hooks/useLocations";
import { useNavigate } from "react-router-dom";
import { useEnergyStorages } from "@/hooks/useEnergyStorages";
import PvSurplusMonitor from "@/components/charging/pv/PvSurplusMonitor";
import MinChargePowerInput from "@/components/charging/MinChargePowerInput";
import GroupChargingModes from "@/components/charging/GroupChargingModes";
import { MIN_CHARGE_FLOOR_W } from "@/lib/chargingMode";

interface Props {
  groupId: string;
  isAdmin: boolean;
  /** Whether the PV surplus switch in energy_settings is on */
  pvSurplusEnabled: boolean;
}

export default function GroupSolarChargingConfig({ groupId, isAdmin, pvSurplusEnabled }: Props) {
  const { config, isLoading, upsert } = useSolarChargingConfig(groupId);
  const { chargePoints } = useChargePoints();
  const { locations } = useLocations();
  const navigate = useNavigate();

  // Determine location from group's charge points
  const groupChargePoints = useMemo(
    () => chargePoints.filter((cp) => (cp as any).group_id === groupId),
    [chargePoints, groupId]
  );
  const locationId = groupChargePoints[0]?.location_id || locations[0]?.id || "";
  const { meters } = useMeters(locationId);

  const [referenceMeter, setReferenceMeter] = useState("");
  const [minPower, setMinPower] = useState(MIN_CHARGE_FLOOR_W);
  const [buffer, setBuffer] = useState(200);
  const [priorityMode, setPriorityMode] = useState("equal_split");
  const [isActive, setIsActive] = useState(true);
  const [storageId, setStorageId] = useState("");
  const [storagePriority, setStoragePriority] = useState("ev_first");
  const [storageCoupled, setStorageCoupled] = useState<boolean | null>(null);
  const { storages } = useEnergyStorages();
  const locationStorages = useMemo(
    () => storages.filter((s: any) => !locationId || s.location_id === locationId),
    [storages, locationId]
  );

  useEffect(() => {
    if (config) {
      setReferenceMeter(config.reference_meter_id || "");
      setMinPower(config.min_charge_power_w);
      setBuffer(config.safety_buffer_w);
      setPriorityMode(config.priority_mode);
      setIsActive(config.is_active);
      setStorageId((config as any).storage_id || "");
      setStoragePriority((config as any).storage_priority || "ev_first");
      setStorageCoupled(config.storage_coupled ?? null);
    }
  }, [config]);

  const bidirectionalMeters = useMemo(
    () => meters.filter((m) => m.meter_function === "bidirectional"),
    [meters]
  );

  useEffect(() => {
    if (!referenceMeter && bidirectionalMeters.length > 0) {
      setReferenceMeter(bidirectionalMeters[0].id);
    }
  }, [bidirectionalMeters, referenceMeter]);

  const handleSave = () => {
    upsert.mutate({
      group_id: groupId,
      reference_meter_id: referenceMeter || null,
      min_charge_power_w: minPower,
      safety_buffer_w: buffer,
      priority_mode: priorityMode,
      is_active: isActive,
      storage_id: storageId || null,
      storage_priority: storagePriority,
      storage_coupled: storageId ? storageCoupled : null,
    } as any);
  };

  if (!pvSurplusEnabled) return null;

  return (
    <div className="space-y-4">


      {/* Reference meter */}
      <div className="space-y-1.5">
        <Label className="text-xs">Referenzzähler (Einspeisezähler)</Label>
        {bidirectionalMeters.length > 0 ? (
          <Select value={referenceMeter} onValueChange={setReferenceMeter} disabled={!isAdmin}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue placeholder="Einspeisezähler wählen" />
            </SelectTrigger>
            <SelectContent>
              {bidirectionalMeters.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name} ({m.meter_number || "—"})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Alert variant="destructive" className="border-yellow-500/50 bg-yellow-500/5">
            <AlertTriangle className="h-3.5 w-3.5 text-yellow-600" />
            <AlertDescription className="text-xs">
              <strong>Kein Einspeisezähler gefunden.</strong> Erstellen Sie einen virtuellen Zähler:
              <span className="font-mono bg-muted px-1 py-0.5 rounded mx-1 text-[10px]">Erzeugung − Verbrauch = Überschuss</span>
              <Button variant="link" size="sm" className="gap-1 px-0 ml-1 h-auto text-xs" onClick={() => navigate("/meters")}>
                <ExternalLink className="h-3 w-3" /> Zählerverwaltung
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <p className="text-[10px] text-muted-foreground flex items-center gap-1">
          <Info className="h-3 w-3" />
          Negativer Leistungswert = verfügbarer PV-Überschuss.
        </p>
      </div>

      {/* Parameters */}
      <div className="grid grid-cols-3 gap-3">
        <MinChargePowerInput value={minPower} onChange={setMinPower} disabled={!isAdmin} />
        <div className="space-y-1">
          <Label className="text-xs">Puffer (W)</Label>
          <Input type="number" value={buffer} onChange={(e) => setBuffer(Number(e.target.value))} min={0} step={50} className="h-8 text-xs" disabled={!isAdmin} />
          <p className="text-[10px] text-muted-foreground">Reserve Gebäude</p>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Priorisierung</Label>
          <Select value={priorityMode} onValueChange={setPriorityMode} disabled={!isAdmin}>
            <SelectTrigger className="h-8 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="first_come">First come</SelectItem>
              <SelectItem value="equal_split">Gleichmäßig</SelectItem>
              <SelectItem value="manual">Manuell</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Modus */}
      <p className="text-xs text-muted-foreground">
        {storageId
          ? "Modus: mit Speicher – Überschuss wird zwischen Speicher und Ladepunkten aufgeteilt."
          : "Modus: nur Bezugszähler – kein Speicher nötig, geregelt wird allein nach dem gewählten Zähler."}
      </p>

      {/* Batteriespeicher (z. B. ELMI All-in-One) */}
      {locationStorages.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <Label className="text-xs">Batteriespeicher</Label>
            <Select value={storageId || "none"} onValueChange={(v) => setStorageId(v === "none" ? "" : v)} disabled={!isAdmin}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Kein Speicher</SelectItem>
                {locationStorages.map((s: any) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Überschuss zuerst</Label>
            <Select value={storagePriority} onValueChange={setStoragePriority} disabled={!isAdmin || !storageId}>
              <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ev_first">Auto zuerst, Rest in Speicher</SelectItem>
                <SelectItem value="storage_first">Speicher zuerst, dann Auto</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      )}

      {storageId && (() => {
        const st: any = locationStorages.find((s: any) => s.id === storageId);
        const auto = st?.device_template === "elmi_aio";
        const effective = storageCoupled ?? auto;
        return (
          <div className="flex items-start justify-between gap-3 rounded-md border p-2">
            <div>
              <Label className="text-xs">Speicher gehört zur Ladestation (z. B. ELMI)</Label>
              <p className="text-[10px] text-muted-foreground">
                Beim Laden darf der Speicher immer entladen. Seine Entladeleistung zählt nicht als PV-Überschuss.{auto && storageCoupled === null ? " Automatisch erkannt (ELMI-Vorlage)." : ""}
              </p>
            </div>
            <Switch checked={effective} onCheckedChange={(v) => setStorageCoupled(v)} disabled={!isAdmin} />
          </div>
        );
      })()}

      {isAdmin && (
        <Button size="sm" onClick={handleSave} disabled={upsert.isPending || minPower < MIN_CHARGE_FLOOR_W} className="gap-1.5">
          <Save className="h-3.5 w-3.5" />
          {upsert.isPending ? "Speichern…" : "Speichern"}
        </Button>
      )}
      <GroupChargingModes chargePoints={groupChargePoints as any} isAdmin={isAdmin} />
      {config && locationId && (
        <div className="pt-2 border-t">
          <PvSurplusMonitor config={config as any} locationId={locationId} />
        </div>
      )}
    </div>
  );
}
