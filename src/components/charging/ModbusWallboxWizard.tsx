import type React from "react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useTenant } from "@/hooks/useTenant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useToast } from "@/hooks/use-toast";
import { Cable } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import LoxoneSourceFields from "./LoxoneSourceFields";
import { validateWallboxConfiguration } from "../../../supabase/functions/wallbox-template-control/configuration";

interface Template {
  id: string;
  vendor: string;
  model: string;
  default_unit_id: number;
  default_port: number;
  is_active: boolean;
}

interface Gateway {
  id: string;
  device_name: string;
  status: string;
}

interface Props {
  onCreated?: () => void;
  /** Pre-selected gateway (hides the gateway dropdown if set). */
  presetGatewayId?: string;
  /** Pre-selected location (hides the location dropdown if set). */
  presetLocationId?: string;
  /** Custom trigger label (e.g. "Wallbox anlegen"). */
  triggerLabel?: string;
  /** Von außen gesteuert (z. B. aus „Ladepunkt hinzufügen“): kein eigener Knopf. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Wird oben in der Maske angezeigt, z. B. die Auswahl der Verbindungsart. */
  header?: React.ReactNode;
}

export default function ModbusWallboxWizard({ onCreated, presetGatewayId, presetLocationId, triggerLabel, open: openProp, onOpenChange, header }: Props) {
  const { toast } = useToast();
  const { t } = useTranslation();
  const { tenant } = useTenant();
  const [openState, setOpenState] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? !!openProp : openState;
  const setOpen = (next: boolean) => { if (controlled) onOpenChange?.(next); else setOpenState(next); };
  const [templates, setTemplates] = useState<Template[]>([]);
  const [gateways, setGateways] = useState<Gateway[]>([]);
  const [locations, setLocations] = useState<{ id: string; name: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  // Ein fest vorgegebenes Gateway erzwingt den direkten Weg; sonst ist beides wählbar.
  const [connection, setConnection] = useState<"gateway" | "loxone">("gateway");
  const viaLoxone = connection === "loxone" && !presetGatewayId;
  const [loxone, setLoxone] = useState({ integrationId: "", powerSensorId: "", energySensorId: "" });
  const [form, setForm] = useState({
    template_id: "",
    gateway_id: presetGatewayId ?? "",
    location_id: presetLocationId ?? "",
    label: "",
    modbus_host: "",
    modbus_port: 502,
    unit_id: 1,
    charging_type: "AC" as "AC" | "DC",
    connector_count: 1,
  });

  // Sync presets when they change while dialog is closed
  useEffect(() => {
    setForm((f) => ({
      ...f,
      gateway_id: presetGatewayId ?? f.gateway_id,
      location_id: presetLocationId ?? f.location_id,
    }));
  }, [presetGatewayId, presetLocationId]);

  useEffect(() => {
    if (!open || !tenant?.id) return;
    (async () => {
      const [tplRes, gwRes, locRes] = await Promise.all([
        supabase.from("wallbox_modbus_templates").select("id,vendor,model,default_unit_id,default_port,is_active").eq("is_active", true).order("vendor"),
        supabase.from("gateway_devices").select("id,device_name,status").eq("tenant_id", tenant.id).order("device_name"),
        supabase.from("locations").select("id,name").eq("tenant_id", tenant.id).order("name"),
      ]);
      const loadError = tplRes.error ?? gwRes.error ?? locRes.error;
      if (loadError) toast({ title: t("modbusW.error"), description: loadError.message, variant: "destructive" });
      setTemplates((tplRes.data ?? []) as Template[]);
      setGateways((gwRes.data ?? []) as Gateway[]);
      setLocations(locRes.data ?? []);
    })();
  }, [open, tenant?.id]);

  const onTemplateChange = (id: string) => {
    const t = templates.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      template_id: id,
      modbus_port: t?.default_port ?? 502,
      unit_id: t?.default_unit_id ?? 1,
    }));
  };

  const submit = async () => {
    if (viaLoxone) {
      if (!form.template_id || !loxone.integrationId || !validateWallboxConfiguration(form)) {
        toast({ title: t("modbusW.requiredLoxone"), variant: "destructive" });
        return;
      }
    } else if (!form.template_id || !form.gateway_id || !form.modbus_host.trim() || !validateWallboxConfiguration(form)) {
      toast({ title: t("modbusW.required"), variant: "destructive" });
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.functions.invoke("wallbox-template-control/instances", {
      body: viaLoxone
        ? {
            connection: "loxone",
            template_id: form.template_id,
            label: form.label.trim() || undefined,
            charging_type: form.charging_type,
            connector_count: form.connector_count,
            loxone_integration_id: loxone.integrationId,
            loxone_bindings: {
              ...(loxone.powerSensorId ? { power_sensor_id: loxone.powerSensorId } : {}),
              ...(loxone.energySensorId ? { energy_sensor_id: loxone.energySensorId } : {}),
            },
          }
        : {
            ...form,
            modbus_host: form.modbus_host.trim(),
            location_id: form.location_id || null,
          },
      method: "POST",
    });
    setSubmitting(false);
    if (error) {
      toast({ title: t("modbusW.error"), description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: t("modbusW.created"), description: t(viaLoxone ? "modbusW.createdLoxoneHint" : "modbusW.createdHint") });
    setOpen(false);
    setLoxone({ integrationId: "", powerSensorId: "", energySensorId: "" });
    setForm({ template_id: "", gateway_id: presetGatewayId ?? "", location_id: presetLocationId ?? "", label: "", modbus_host: "", modbus_port: 502, unit_id: 1, charging_type: "AC", connector_count: 1 });
    onCreated?.();
  };

  const testConnection = async () => {
    toast({ title: t("modbusW.notice"), description: t("modbusW.testHint") });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild>
          <Button variant="outline">
            <Cable className="h-4 w-4 mr-2" />{triggerLabel ?? t("modbusW.trigger")}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("modbusW.title")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          {header}
          {!presetGatewayId && (
            <div>
              <Label htmlFor="modbus-connection">{t("modbusW.connection")} *</Label>
              <Select value={connection} onValueChange={(v) => setConnection(v === "loxone" ? "loxone" : "gateway")}>
                <SelectTrigger id="modbus-connection"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gateway">{t("modbusW.viaGateway")}</SelectItem>
                  <SelectItem value="loxone">{t("modbusW.viaLoxone")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          {viaLoxone && (
            <LoxoneSourceFields
              tenantId={tenant?.id}
              locationId={presetLocationId}
              value={loxone}
              onChange={(v, locationId) => { setLoxone(v); if (locationId) setForm((f) => ({ ...f, location_id: locationId })); }}
            />
          )}

          {!presetGatewayId && !viaLoxone && (
            <div>
              <Label>{t("modbusW.gateway")} *</Label>
              <Select value={form.gateway_id} onValueChange={(v) => setForm({ ...form, gateway_id: v })}>
                <SelectTrigger><SelectValue placeholder={t("modbusW.chooseGateway")} /></SelectTrigger>
                <SelectContent>
                  {gateways.map((g) => (
                    <SelectItem key={g.id} value={g.id}>{g.device_name} ({g.status})</SelectItem>
                  ))}
                  {gateways.length === 0 && (
                    <div className="px-3 py-2 text-sm text-muted-foreground">{t("modbusW.noGateway")}</div>
                  )}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>{t("modbusW.template")} *</Label>
            <Select value={form.template_id} onValueChange={onTemplateChange}>
              <SelectTrigger><SelectValue placeholder={t("modbusW.chooseTemplate")} /></SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.vendor} – {t.model}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {templates.length === 0 && (
              <p className="text-xs text-muted-foreground mt-1">
                {t("modbusW.noTemplate")}
              </p>
            )}
          </div>

          {!presetLocationId && !viaLoxone && (
            <div>
              <Label>{t("modbusW.location")}</Label>
              <Select value={form.location_id} onValueChange={(v) => setForm({ ...form, location_id: v })}>
                <SelectTrigger><SelectValue placeholder={t("modbusW.chooseLocation")} /></SelectTrigger>
                <SelectContent>
                  {locations.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div>
            <Label>{t("modbusW.label")}</Label>
            <Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={t("modbusW.labelPlaceholder")} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label htmlFor="modbus-system">{t("modbusW.system")} *</Label>
              <Select value={form.charging_type} onValueChange={(v) => {
                if (v === "AC" || v === "DC") setForm({ ...form, charging_type: v });
              }}>
                <SelectTrigger id="modbus-system"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="AC">{t("modbusW.ac")}</SelectItem>
                  <SelectItem value="DC">{t("modbusW.dc")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="modbus-connectors">{t("modbusW.connectors")} *</Label>
              <Input id="modbus-connectors" type="number" min="1" step="1" value={form.connector_count}
                onChange={(e) => setForm({ ...form, connector_count: Number(e.target.value) })} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("modbusW.connectorHint")}</p>

          {viaLoxone ? (
            <Alert>
              <AlertDescription className="text-xs">{t("modbusW.loxoneModeHint")}</AlertDescription>
            </Alert>
          ) : (
            <>
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Label htmlFor="modbus-host">{t("modbusW.host")} *</Label>
              <Input id="modbus-host" aria-describedby="modbus-host-help" value={form.modbus_host} onChange={(e) => setForm({ ...form, modbus_host: e.target.value })} placeholder="192.168.1.50" />
            </div>
            <div>
              <Label>Port</Label>
              <Input type="number" value={form.modbus_port} onChange={(e) => setForm({ ...form, modbus_port: Number(e.target.value) })} />
            </div>
          </div>

          <div id="modbus-host-help" className="space-y-2 text-xs text-muted-foreground">
            <p>{t("modbusW.hostHint")}</p>
            <p>{t("modbusW.loxoneHint")}</p>
          </div>

          <div>
            <Label>Unit-ID</Label>
            <Input type="number" value={form.unit_id} onChange={(e) => setForm({ ...form, unit_id: Number(e.target.value) })} />
          </div>

          <Alert>
            <AlertDescription className="text-xs">
              {t("modbusW.bridgeHint")}
            </AlertDescription>
          </Alert>
            </>
          )}
        </div>
        <DialogFooter>
          {!viaLoxone && <Button variant="outline" onClick={testConnection}>{t("modbusW.test")}</Button>}
          <Button onClick={submit} disabled={submitting}>
            {submitting ? t("modbusW.creating") : t("modbusW.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
