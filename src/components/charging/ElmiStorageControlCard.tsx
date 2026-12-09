import { Fragment, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { useMeters } from "@/hooks/useMeters";
import { useLoxoneSensors } from "@/hooks/useLoxoneSensors";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import StorageControlHistoryCard from "@/components/charging/StorageControlHistoryCard";
import StorageEmsCard from "@/components/charging/StorageEmsCard";
import { BatteryCharging, ChevronDown, HeartPulse, Lock, Send } from "lucide-react";
import { elmiPowerLimits, isElmiStorage, storageSetpointFactor } from "../../../supabase/functions/_shared/elmiRegisterSettings";
import { ELMI_READ_REGISTERS, ELMI_WRITE_REGISTERS, elmiRegisterFormat } from "@/lib/elmiRegisters";

interface Props {
  chargePoint: { id: string; tenant_id: string; location_id?: string | null; name: string; vendor?: string | null; model?: string | null };
  canEdit: boolean;
}

const NONE = "__none__";
const num = (v: unknown, digits = 1) =>
  Number(v ?? 0).toLocaleString("de-DE", { maximumFractionDigits: digits });
const when = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) : "–";

/**
 * Energiemanagement des integrierten Speichers (ELMI AiO 360):
 * Modbus-Anbindung über den Loxone Miniserver, Heartbeat, Nullregelung am
 * Hausanschluss mit Zeitfenster, Leistungsgrenzen und Registertabelle.
 */
export default function ElmiStorageControlCard({ chargePoint: cp, canEdit }: Props) {
  const { t: tr } = useTranslation();
  const t = (k: string) => tr(k as any);
  const qc = useQueryClient();
  const isElmi = /elmi/i.test(`${cp.vendor ?? ""} ${cp.model ?? ""}`);

  const { data: storages = [] } = useQuery({
    queryKey: ["energy-storages", cp.tenant_id, "cp-card"],
    enabled: !!cp.tenant_id,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("energy_storages").select("*").eq("tenant_id", cp.tenant_id).order("name");
      if (error) throw error;
      return (data ?? []) as any[];
    },
  });
  const storage = storages.find((s) => s.charge_point_id === cp.id) ?? null;
  const candidates = storages.filter((s) => !s.charge_point_id && (!s.location_id || !cp.location_id || s.location_id === cp.location_id));
  const fixedElmi = isElmi || isElmiStorage(storage);
  const locationId = storage?.location_id ?? cp.location_id ?? undefined;

  const [linkId, setLinkId] = useState("");
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<any>(null);
  const [manualKw, setManualKw] = useState("0");
  const [openRegisterGroups, setOpenRegisterGroups] = useState<Set<string>>(() => new Set());

  const toggleRegisterGroup = (group: string) => {
    setOpenRegisterGroups((current) => {
      const next = new Set(current);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  useEffect(() => {
    if (!storage) { setForm(null); return; }
    setForm({
      zero_ref_meter_id: storage.zero_ref_meter_id ?? "",
      zero_schedule_mode: storage.zero_schedule_mode ?? "always",
      zero_window_start: String(storage.zero_window_start ?? "22:00").slice(0, 5),
      zero_window_end: String(storage.zero_window_end ?? "08:00").slice(0, 5),
      zero_buffer_kw: Number(storage.zero_buffer_kw ?? 0.5),
      min_soc_pct: Number(storage.min_soc_pct ?? 5),
      max_charge_kw: Number(storage.max_charge_kw ?? 0),
      max_discharge_kw: Number(storage.max_discharge_kw ?? 0),
      setpoint_integration_id: storage.setpoint_integration_id ?? "",
      setpoint_control_uuid: storage.setpoint_control_uuid ?? "",
      heartbeat_control_uuid: storage.heartbeat_control_uuid ?? "",
      setpoint_send_factor: storageSetpointFactor(storage),
      heartbeat_mode: storage.heartbeat_mode ?? "pulse",
      cp_power_unit: fixedElmi ? "kW" : storage.cp_power_unit ?? "",
      register_bindings: { ...(storage.register_bindings ?? {}) },
    });
    // Formular nur bei anderem Speicher oder nach dem Speichern neu füllen, nicht bei jedem Statusabruf.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storage?.id, storage?.heartbeat_control_uuid, storage?.setpoint_control_uuid, storage?.setpoint_send_factor, storage?.heartbeat_mode, storage?.cp_power_unit]);

  const { data: integrations = [] } = useQuery({
    queryKey: ["storage-loxone-integrations", locationId],
    enabled: !!locationId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("location_integrations")
        .select("id, custom_name, integrations(name, type)")
        .eq("location_id", locationId ?? "");
      if (error) throw error;
      return (data ?? []).filter((r: any) => String(r.integrations?.type ?? "").toLowerCase().includes("loxone"));
    },
  });

  const { meters } = useMeters(locationId);
  const { data: sensors = [] } = useLoxoneSensors(form?.setpoint_integration_id || undefined, "loxone_miniserver");
  const sensorById = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["energy-storages"] });

  if (!isElmi && !storage) return null;

  const fail = (message: string) => toast({ title: t("common.error"), description: message, variant: "destructive" });

  const link = async () => {
    setBusy(true);
    const { error } = linkId
      ? await supabase.from("energy_storages").update({ charge_point_id: cp.id, ...(isElmi ? { setpoint_send_factor: 10000, heartbeat_mode: "counter" } : {}) } as any).eq("id", linkId).eq("tenant_id", cp.tenant_id)
      : await supabase.from("energy_storages").insert({
          tenant_id: cp.tenant_id, location_id: cp.location_id ?? null, charge_point_id: cp.id,
          name: `${t("elmiCtl.storageOf")} ${cp.name}`.slice(0, 120), device_template: "elmi_aio",
          setpoint_send_factor: 10000, // ELMI Register 1200: 1 kW = 10000
          heartbeat_mode: "counter", // Register 1204 muss sich alle 30 s ändern
        } as any);
    setBusy(false);
    if (error) return fail(error.message);
    refresh();
  };

  if (!storage || !form) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><BatteryCharging className="h-4 w-4" />{t("elmiCtl.title")}</CardTitle>
          <CardDescription>{t("elmiCtl.noStorage")}</CardDescription>
        </CardHeader>
        {canEdit && (
          <CardContent className="flex flex-wrap items-end gap-3">
            {candidates.length > 0 && (
              <div className="min-w-56">
                <Label>{t("elmiCtl.existingStorage")}</Label>
                <Select value={linkId || NONE} onValueChange={(v) => setLinkId(v === NONE ? "" : v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("elmiCtl.createNew")}</SelectItem>
                    {candidates.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <Button onClick={link} disabled={busy}>{linkId ? t("elmiCtl.link") : t("elmiCtl.create")}</Button>
          </CardContent>
        )}
      </Card>
    );
  }

  const set = (patch: Record<string, unknown>) => setForm((f: any) => ({ ...f, ...patch }));

  const isAuto = storage.control_mode === "zero_grid";

  /** Speichert die Einstellungen; die Betriebsart (Automatik/Manuell) schaltet nur das Backend. */
  const save = async (forAuto = false): Promise<boolean> => {
    if ((forAuto || isAuto) && (!form.zero_ref_meter_id || !form.setpoint_integration_id || !form.setpoint_control_uuid.trim())) {
      fail(t("elmiCtl.missingForZero"));
      return false;
    }
    const factor = fixedElmi ? 10000 : Number(String(form.setpoint_send_factor).replace(",", "."));
    if (!Number.isFinite(factor) || factor <= 0 || factor > 1_000_000) { fail(t("elmiCtl.factor")); return false; }
    setBusy(true);
    const { error } = await supabase.from("energy_storages").update({
      zero_ref_meter_id: form.zero_ref_meter_id || null,
      zero_schedule_mode: form.zero_schedule_mode,
      zero_window_start: form.zero_window_start || "22:00",
      zero_window_end: form.zero_window_end || "08:00",
      zero_buffer_kw: Math.max(0, Number(form.zero_buffer_kw) || 0),
      min_soc_pct: Math.min(100, Math.max(0, Number(form.min_soc_pct) || 0)),
      ...(!fixedElmi ? { max_charge_kw: Math.max(0, Number(form.max_charge_kw) || 0), max_discharge_kw: Math.max(0, Number(form.max_discharge_kw) || 0) } : {}),
      setpoint_integration_id: form.setpoint_integration_id || null,
      setpoint_control_uuid: form.setpoint_control_uuid.trim() || null,
      heartbeat_control_uuid: form.heartbeat_control_uuid.trim() || null,
      setpoint_send_factor: factor,
      heartbeat_mode: form.heartbeat_mode,
      cp_power_unit: fixedElmi ? "kW" : ["W", "kW"].includes(form.cp_power_unit) ? form.cp_power_unit : null,
      register_bindings: form.register_bindings,
    } as any).eq("id", storage.id).eq("tenant_id", storage.tenant_id);
    setBusy(false);
    if (error) { fail(error.message); return false; }
    if (!forAuto) toast({ title: t("elmiCtl.saved") });
    refresh();
    return true;
  };

  const call = async (body: Record<string, unknown>) => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("storage-control", { body: { storageId: storage.id, ...body } });
    setBusy(false);
    refresh();
    if (error || !data?.success) { fail(data?.error || error?.message || t("elmiCtl.sendFailed")); return null; }
    return data;
  };

  const toggleHeartbeat = async (enabled: boolean) => {
    const r = await call({ action: "heartbeat", enabled });
    if (r) toast({ title: enabled ? t("elmiCtl.hbOn") : t("elmiCtl.hbOff") });
  };

  const setMode = async (mode: "auto" | "manual") => {
    if (mode === "auto" && !(await save(true))) return;
    const r = await call({ action: "mode", mode });
    if (!r) return;
    toast(mode === "auto"
      ? { title: t("elmiCtl.autoOn"), description: r.appliedKw != null ? `${t("elmiCtl.lastSetpoint")}: ${num(r.appliedKw)} kW` : undefined }
      : { title: t("elmiCtl.manualOn"), description: t("elmiCtl.manualOnHint") });
  };

  const sendManual = async () => {
    const kw = Number(String(manualKw).replace(",", "."));
    if (!Number.isFinite(kw)) return;
    const r = await call({ action: "setpoint", kw });
    if (r) toast({
      title: `${t("elmiCtl.sent")}: ${num(r.appliedKw)} kW`,
      description: [`${t("elmiCtl.sentRaw")}: ${num(r.sentValue, 3)}`, r.appliedKw !== kw ? (r.limiting ? `${t("elmiCtl.limitedBy")}: ${t(`ctlLog.limit.${r.limiting}`)}` : t("elmiCtl.limited")) : "", r.switchedToManual ? t("elmiCtl.switchedManual") : ""].filter(Boolean).join(" · "),
    });
  };

  const stateKey = storage.control_mode === "zero_grid" ? (storage.zero_last_state ?? "waiting") : "off";
  const stateOk = stateKey === "active";
  // Werte der Station aus den zugeordneten Miniserver-Werten der Registertabelle.
  const live = (key: string) => {
    const s = sensorById.get(storage.register_bindings?.[key] ?? "");
    return s ? `${s.rawValue != null ? num(s.rawValue, 2) : s.value} ${s.unit || ((key === "cp_a_power_w" || key === "cp_b_power_w") ? form.cp_power_unit ?? "" : "")}`.trim() : null;
  };
  const hbSaved = !!storage.heartbeat_control_uuid && !!storage.setpoint_integration_id;
  const currentPct = storage.current_soc_pct;
  const limits = elmiPowerLimits(storage, sensors);
  const limitText = (v: number | null) => v === null ? "–" : `${num(v)} kW`;

  return (
    <>
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base"><BatteryCharging className="h-4 w-4" />{t("elmiCtl.title")}</CardTitle>
          <Badge variant={stateOk ? "default" : "secondary"}>{t(`elmiCtl.state.${stateKey}`)}</Badge>
        </div>
        <CardDescription>{t("elmiCtl.desc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Live-Status */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.soc")}</p><p className="font-semibold">{live("soc_pct") ?? (currentPct != null ? `${num(currentPct, 0)} %` : "–")}</p><p className="text-xs text-muted-foreground">{storage.soc_updated_at ? when(storage.soc_updated_at) : t("ctlLog.socUnknown")}</p></div>
          <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.lastSetpoint")}</p><p className="font-semibold">{storage.last_setpoint_at ? `${num(storage.last_setpoint_kw)} kW` : "–"}</p><p className="text-xs text-muted-foreground">{when(storage.last_setpoint_at)}</p></div>
          <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.maxCharge")}</p><p className="font-semibold">{fixedElmi ? limitText(limits.maxChargeKw) : `${num(storage.max_charge_kw)} kW`}</p>{!fixedElmi && live("available_charge_w") && <p className="text-xs text-muted-foreground">{t("elmiCtl.fromStation")}: {live("available_charge_w")}</p>}</div>
          <div className="border rounded-lg p-3"><p className="text-xs text-muted-foreground">{t("elmiCtl.maxDischarge")}</p><p className="font-semibold">{fixedElmi ? limitText(limits.maxDischargeKw) : `${num(storage.max_discharge_kw)} kW`}</p>{!fixedElmi && live("available_discharge_w") && <p className="text-xs text-muted-foreground">{t("elmiCtl.fromStation")}: {live("available_discharge_w")}</p>}</div>
        </div>
        {storage.last_setpoint_error && <p className="text-sm text-destructive">{t("elmiCtl.lastError")}: {storage.last_setpoint_error}</p>}

        {/* A. Modbus über Miniserver + Heartbeat */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("elmiCtl.secConnection")}</h3>
          <div className="grid md:grid-cols-3 gap-3 items-end">
            <div><Label>{t("storageCtl.integration")}</Label>
              <Select value={form.setpoint_integration_id || NONE} onValueChange={(v) => set({ setpoint_integration_id: v === NONE ? "" : v })} disabled={!canEdit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>–</SelectItem>
                  {integrations.map((i: any) => <SelectItem key={i.id} value={i.id}>{i.custom_name || i.integrations?.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>{t("elmiCtl.setpointInput")}</Label>
              <Input value={form.setpoint_control_uuid} onChange={(e) => set({ setpoint_control_uuid: e.target.value })} placeholder="1a2b3c4d-…" disabled={!canEdit} />
            </div>
            <div><Label>{t("elmiCtl.heartbeatInput")}</Label>
              <Input value={form.heartbeat_control_uuid} onChange={(e) => set({ heartbeat_control_uuid: e.target.value })} placeholder="1a2b3c4d-…" disabled={!canEdit} />
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-3">
            {!fixedElmi && <div><Label htmlFor="elmi-factor">{t("elmiCtl.factor")}</Label>
              <Input id="elmi-factor" type="number" min={0} step="any" value={form.setpoint_send_factor} onChange={(e) => set({ setpoint_send_factor: e.target.value })} disabled={!canEdit} />
              <p className="text-xs text-muted-foreground mt-1">{t("elmiCtl.factorHint")}</p>
            </div>}
            <div><Label>{t("elmiCtl.hbMode")}</Label>
              <Select value={form.heartbeat_mode} onValueChange={(v) => set({ heartbeat_mode: v })} disabled={!canEdit}>
                <SelectTrigger aria-label={t("elmiCtl.hbMode")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pulse">{t("elmiCtl.hbMode.pulse")}</SelectItem>
                  <SelectItem value="counter">{t("elmiCtl.hbMode.counter")}</SelectItem>
                  <SelectItem value="enable">{t("elmiCtl.hbMode.enable")}</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground mt-1">{t("elmiCtl.hbModeHint")}</p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 rounded-md border p-3">
            <div>
              <Label className="flex items-center gap-1.5"><HeartPulse className="h-4 w-4" />{t("elmiCtl.heartbeat")}</Label>
              <p className="text-xs text-muted-foreground">
                {!hbSaved ? t("elmiCtl.hbNeedsInput")
                  : storage.heartbeat_last_error ? <span className="text-destructive">{t("elmiCtl.lastError")}: {t("cpLive.heartbeatError")}</span>
                  : `${storage.heartbeat_enabled ? t("elmiCtl.hbStateOn") : t("elmiCtl.hbStateOff")} · ${t("elmiCtl.hbConfirmed")}: ${when(storage.heartbeat_last_sent_at)}`}
              </p>
              <p className="text-xs text-muted-foreground">{t("elmiCtl.hbHint")}</p>
            </div>
            <Switch checked={!!storage.heartbeat_enabled} onCheckedChange={toggleHeartbeat} disabled={!canEdit || !hbSaved || busy} aria-label={t("elmiCtl.heartbeat")} />
          </div>
        </section>

        {/* B. Nullregelung */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold">{t("elmiCtl.secZero")}</h3>
              <p className="text-xs text-muted-foreground">{t("elmiCtl.zeroHint")}</p>
            </div>
            <div className="inline-flex rounded-full border p-0.5" role="group" aria-label={t("elmiCtl.mode")}>
              <Button size="sm" className="rounded-full" variant={isAuto ? "default" : "ghost"} aria-pressed={isAuto}
                onClick={() => !isAuto && setMode("auto")} disabled={!canEdit || busy}>{t("elmiCtl.modeAuto")}</Button>
              <Button size="sm" className="rounded-full" variant={!isAuto ? "default" : "ghost"} aria-pressed={!isAuto}
                onClick={() => isAuto && setMode("manual")} disabled={!canEdit || busy}>{t("elmiCtl.modeManual")}</Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t(isAuto ? "elmiCtl.modeAutoHint" : "elmiCtl.modeManualHint")}</p>
          {storage.control_mode === "pv_surplus" && <p className="text-xs text-muted-foreground">{t("elmiCtl.replacesPv")}</p>}
          <div className="grid md:grid-cols-3 gap-3">
            <div><Label>{t("elmiCtl.refMeter")}</Label>
              <Select value={form.zero_ref_meter_id || NONE} onValueChange={(v) => set({ zero_ref_meter_id: v === NONE ? "" : v })} disabled={!canEdit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>–</SelectItem>
                  {meters.filter((m: any) => !m.is_archived).map((m: any) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>{t("elmiCtl.schedule")}</Label>
              <Select value={form.zero_schedule_mode} onValueChange={(v) => set({ zero_schedule_mode: v })} disabled={!canEdit}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="always">{t("elmiCtl.always")}</SelectItem>
                  <SelectItem value="window">{t("elmiCtl.window")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.zero_schedule_mode === "window" && (
              <div className="grid grid-cols-2 gap-2">
                <div><Label htmlFor="elmi-from">{t("elmiCtl.from")}</Label><Input id="elmi-from" type="time" value={form.zero_window_start} onChange={(e) => set({ zero_window_start: e.target.value })} disabled={!canEdit} /></div>
                <div><Label htmlFor="elmi-to">{t("elmiCtl.to")}</Label><Input id="elmi-to" type="time" value={form.zero_window_end} onChange={(e) => set({ zero_window_end: e.target.value })} disabled={!canEdit} /></div>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {!fixedElmi && <><div><Label htmlFor="elmi-maxc">{t("elmiCtl.maxCharge")} (kW)</Label><Input id="elmi-maxc" type="number" min={0} step="0.1" value={form.max_charge_kw} onChange={(e) => set({ max_charge_kw: e.target.value })} disabled={!canEdit} /></div>
            <div><Label htmlFor="elmi-maxd">{t("elmiCtl.maxDischarge")} (kW)</Label><Input id="elmi-maxd" type="number" min={0} step="0.1" value={form.max_discharge_kw} onChange={(e) => set({ max_discharge_kw: e.target.value })} disabled={!canEdit} /></div></>}
            <div><Label htmlFor="elmi-buf">{t("elmiCtl.buffer")} (kW)</Label><Input id="elmi-buf" type="number" min={0} step="0.1" value={form.zero_buffer_kw} onChange={(e) => set({ zero_buffer_kw: e.target.value })} disabled={!canEdit} /></div>
            <div><Label htmlFor="elmi-soc">{t("elmiCtl.minSoc")} (%)</Label><Input id="elmi-soc" type="number" min={0} max={100} value={form.min_soc_pct} onChange={(e) => set({ min_soc_pct: e.target.value })} disabled={!canEdit} /></div>
          </div>
          <p className="text-xs text-muted-foreground flex items-center gap-1"><Lock className="h-3 w-3" />{t("elmiCtl.safety").replace("{min}", num(storage.min_setpoint_kw))}</p>
        </section>

        {/* C. Registertabelle */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">{t("elmiCtl.secRegisters")}</h3>
          <p className="text-xs text-muted-foreground">{t("elmiCtl.registersHint")}</p>
          {!fixedElmi && <div className="max-w-sm">
            <Label>{t("cpLive.unit")}</Label>
            <Select value={form.cp_power_unit || NONE} disabled={!canEdit} onValueChange={(v) => set({ cp_power_unit: v === NONE ? "" : v })}>
              <SelectTrigger aria-label={t("cpLive.unit")}><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value={NONE}>{t("elmiCtl.notAssigned")}</SelectItem><SelectItem value="W">W</SelectItem><SelectItem value="kW">kW</SelectItem></SelectContent>
            </Select>
          </div>}
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("elmiCtl.colRegister")}</TableHead>
                  <TableHead>{t("elmiCtl.colName")}</TableHead>
                  <TableHead>{t("elmiCtl.colFormat")}</TableHead>
                  <TableHead>{t("elmiCtl.colAccess")}</TableHead>
                  <TableHead>{t("elmiCtl.colSource")}</TableHead>
                  <TableHead className="text-right">{t("elmiCtl.colValue")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ELMI_READ_REGISTERS.map((r, i) => {
                  const bound = form.register_bindings?.[r.key] ?? "";
                  const s = bound ? sensorById.get(bound) : undefined;
                  const newGroup = i === 0 || ELMI_READ_REGISTERS[i - 1].group !== r.group;
                  const groupOpen = openRegisterGroups.has(r.group);
                  return (
                    <Fragment key={r.address}>
                      {newGroup && (
                        <TableRow className="bg-muted/40 hover:bg-muted/40" data-register-group={r.group}>
                          <TableCell colSpan={6} className="p-0">
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-9 w-full justify-between rounded-none px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                              onClick={() => toggleRegisterGroup(r.group)}
                              aria-expanded={groupOpen}
                              aria-label={`${t(`elmiCtl.grp.${r.group}`)}: ${t(groupOpen ? "elmiCtl.collapseGroup" : "elmiCtl.expandGroup")}`}
                            >
                              {t(`elmiCtl.grp.${r.group}`)}
                              <ChevronDown className={`h-4 w-4 transition-transform ${groupOpen ? "rotate-180" : ""}`} />
                            </Button>
                          </TableCell>
                        </TableRow>
                      )}
                      {groupOpen && <TableRow>
                        <TableCell className="font-mono">{r.address}</TableCell>
                        <TableCell>{t(`elmiCtl.reg.${r.key}`)}{r.values && <p className="text-xs text-muted-foreground">{r.values}</p>}</TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{elmiRegisterFormat(r)}</TableCell>
                        <TableCell>{t("elmiCtl.read")}</TableCell>
                        <TableCell className="min-w-48">
                          <Select value={bound || NONE} disabled={!canEdit || !form.setpoint_integration_id}
                            onValueChange={(v) => set({ register_bindings: { ...form.register_bindings, [r.key]: v === NONE ? undefined : v } })}>
                            <SelectTrigger aria-label={`${t("elmiCtl.colSource")} ${r.address}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>{t("elmiCtl.notAssigned")}</SelectItem>
                              {sensors.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}{x.room ? ` · ${x.room}` : ""}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {s ? `${s.rawValue != null ? num(s.rawValue, 2) : s.value} ${s.unit || ((r.key === "cp_a_power_w" || r.key === "cp_b_power_w") ? form.cp_power_unit ?? "" : "")}`.trim() : "–"}
                        </TableCell>
                      </TableRow>}
                    </Fragment>
                  );
                })}
                <TableRow className="bg-muted/40 hover:bg-muted/40" data-register-group="write">
                  <TableCell colSpan={6} className="p-0">
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-9 w-full justify-between rounded-none px-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                      onClick={() => toggleRegisterGroup("write")}
                      aria-expanded={openRegisterGroups.has("write")}
                      aria-label={`${t("elmiCtl.grp.write")}: ${t(openRegisterGroups.has("write") ? "elmiCtl.collapseGroup" : "elmiCtl.expandGroup")}`}
                    >
                      {t("elmiCtl.grp.write")}
                      <ChevronDown className={`h-4 w-4 transition-transform ${openRegisterGroups.has("write") ? "rotate-180" : ""}`} />
                    </Button>
                  </TableCell>
                </TableRow>
                {openRegisterGroups.has("write") && <>
                  <TableRow>
                    <TableCell className="font-mono">{ELMI_WRITE_REGISTERS.set_power}</TableCell>
                    <TableCell>{t("elmiCtl.reg.set_power")}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">S32 · ×0,1 · W</TableCell>
                    <TableCell>{t("elmiCtl.write")}</TableCell>
                    <TableCell>
                      {canEdit ? (
                        <div className="flex items-center gap-2">
                          <Input className="w-24" inputMode="decimal" value={manualKw} onChange={(e) => setManualKw(e.target.value)} aria-label={t("elmiCtl.manualKw")} />
                          <span className="text-sm text-muted-foreground">kW</span>
                          <Button size="sm" variant="outline" onClick={sendManual} disabled={busy || !storage.setpoint_control_uuid || !storage.setpoint_integration_id}>
                            <Send className="h-3.5 w-3.5 mr-1" />{t("elmiCtl.send")}
                          </Button>
                        </div>
                      ) : "–"}
                    </TableCell>
                    <TableCell className="text-right font-medium">{storage.last_setpoint_at ? `${num(storage.last_setpoint_kw)} kW (→ ${num(Number(storage.last_setpoint_kw ?? 0) * storageSetpointFactor(storage), 3)})` : "–"}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-mono">{ELMI_WRITE_REGISTERS.heartbeat}</TableCell>
                    <TableCell>{t("elmiCtl.reg.heartbeat")}</TableCell>
                    <TableCell className="whitespace-nowrap text-xs text-muted-foreground">U32</TableCell>
                    <TableCell>{t("elmiCtl.write")}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{t("elmiCtl.hbBySwitch")}</TableCell>
                    <TableCell className="text-right font-medium">{storage.heartbeat_enabled ? t("elmiCtl.hbStateOn") : t("elmiCtl.hbStateOff")}</TableCell>
                  </TableRow>
                </>}
              </TableBody>
            </Table>
          </div>
          {canEdit && <p className="text-xs text-muted-foreground">{t("elmiCtl.manualHint")}</p>}
        </section>

        {canEdit && <Button onClick={() => save()} disabled={busy}>{t("common.save")}</Button>}
      </CardContent>
    </Card>
    {fixedElmi && <StorageEmsCard storage={storage} locationId={locationId} canEdit={canEdit} />}
    <StorageControlHistoryCard storageId={storage.id} storageName={storage.name} />
    </>
  );
}
