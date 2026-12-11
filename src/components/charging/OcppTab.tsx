import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { ChevronDown, ChevronRight, Copy, KeyRound, Pencil, RefreshCw, Save, TriangleAlert, Wifi, WifiOff, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslation } from "@/hooks/useTranslation";
import { toast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import OcppLogViewer from "@/components/charging/OcppLogViewer";
import StationMergeCard from "@/components/charging/StationMergeCard";
import { getOcppWssUrl, getOcppWsUrl } from "@/lib/ocppEnvironment";
import { isChargePointOnline } from "@/lib/formatCharging";
import { showsOcppTabContent, stationConnection } from "@/lib/chargePointConnection";
import { getChargePointStatusMeta } from "@/lib/chargePointStatusPresentation";
import { normalizeConnectorStatus } from "@/lib/formatCharging";
import { compareOcppModbus, configRows, isStale, latestSamples, ocppConnectionUrl, sampleIntervalSeconds, type OcppSampleRow } from "@/lib/ocppValues";
import type { ChargePointConnector } from "@/hooks/useChargePointConnectors";

interface OcppChargePoint {
  id: string; name: string; ocpp_id: string | null; data_source?: string | null; ocpp_link?: string | null;
  connection_protocol?: string | null; auth_required?: boolean | null; ocpp_password_set?: boolean | null;
  ws_connected?: boolean | null; last_heartbeat?: string | null; last_ws_pong_at?: string | null;
  vendor?: string | null; model?: string | null; firmware_version?: string | null;
}

interface Props {
  chargePoint: OcppChargePoint;
  connectors: ChargePointConnector[];
  isAdmin: boolean;
  /** Fragt die Konfiguration der Wallbox neu ab (GetConfiguration). */
  onRequestConfiguration: () => Promise<unknown>;
  /** Station mit Modbus + OCPP an AICONO: Zustand und Ladeleistung je Anschluss aus beiden Quellen. */
  compare?: {
    ocppOnline: boolean;
    ocppPower: Record<number, { powerKw?: number | null } | undefined> | undefined;
    modbus: Record<number, { status?: string | null; powerKw?: number | null } | undefined> | undefined;
  };
}

const num = (v: number, digits = 2) => v.toLocaleString("de-DE", { maximumFractionDigits: digits });
const when = (at: string | null | undefined) => (at ? format(new Date(at), "dd.MM.yyyy HH:mm:ss") : "—");

/**
 * Reiter „OCPP“: Verbindung und Passwort, alle Daten, die AICONO per OCPP von der Wallbox erhält, und der Verlauf.
 * Bei einer Station, die per OCPP an ein fremdes Backend meldet, steht hier nur der Hinweis.
 */
export default function OcppTab({ chargePoint: cp, connectors, isAdmin, onRequestConfiguration, compare }: Props) {
  const { t } = useTranslation();
  const tr = (key: string) => t(key as any) as string;

  if (!showsOcppTabContent(cp)) {
    return (
      <div className="space-y-6">
        <StationMergeCard targetId={cp.id} isAdmin={isAdmin} />
        <Card>
          <CardHeader><CardTitle>{tr("ocppTab.externalTitle")}</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-muted-foreground" data-testid="ocpp-external-note">{tr("ocppTab.externalNote")}</p></CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <StationMergeCard targetId={cp.id} isAdmin={isAdmin} />
      <ConnectionCard cp={cp} isAdmin={isAdmin} tr={tr} />
      {compare && stationConnection(cp) === "modbus_ocpp_aicono" && <CompareCard connectors={connectors} compare={compare} tr={tr} />}
      <ValuesCard cp={cp} connectors={connectors} isAdmin={isAdmin} tr={tr} onRequestConfiguration={onRequestConfiguration} />
      <div className="space-y-2">
        <h3 className="text-base font-semibold">{tr("ocppTab.history")}</h3>
        <OcppLogViewer chargePointId={cp.id} />
      </div>
    </div>
  );
}

/** OCPP- und Modbus-Werte je Anschluss nebeneinander; Abweichungen sind markiert. Für die Abrechnung zählt OCPP. */
function CompareCard({ connectors, compare, tr }: { connectors: ChargePointConnector[]; compare: NonNullable<Props["compare"]>; tr: (k: string) => string }) {
  const ocpp = Object.fromEntries(connectors.map((c) => [c.connector_id, {
    status: normalizeConnectorStatus(c.status, compare.ocppOnline), powerKw: compare.ocppPower?.[c.connector_id]?.powerKw ?? null,
  }]));
  const rows = compareOcppModbus(connectors.map((c) => c.connector_id), ocpp, compare.modbus ?? {});
  const state = (s: string | null) => (s ? tr(getChargePointStatusMeta(s).labelKey) : "—");
  const kw = (v: number | null) => (v === null ? "—" : `${num(v, 1)} kW`);
  const mark = (differs: boolean) => differs && <Badge variant="outline" className="ml-2 border-[hsl(var(--chart-3))] text-[hsl(var(--chart-3))]"><TriangleAlert className="mr-1 h-3 w-3" />{tr("ocppCmp.differs")}</Badge>;
  return (
    <Card data-testid="ocpp-modbus-compare">
      <CardHeader><CardTitle>{tr("ocppCmp.title")}</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">{tr("ocppCmp.intro")}</p>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("ocppCmp.connector")}</TableHead>
                <TableHead>{tr("ocppCmp.stateOcpp")}</TableHead>
                <TableHead>{tr("ocppCmp.stateModbus")}</TableHead>
                <TableHead>{tr("ocppCmp.powerOcpp")}</TableHead>
                <TableHead>{tr("ocppCmp.powerModbus")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.connectorId}>
                  <TableCell>{r.connectorId}</TableCell>
                  <TableCell>{state(r.ocppStatus)}</TableCell>
                  <TableCell>{state(r.modbusStatus)}{mark(r.statusDiffers)}</TableCell>
                  <TableCell>{kw(r.ocppKw)}</TableCell>
                  <TableCell>{kw(r.modbusKw)}{mark(r.powerDiffers)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {!compare.ocppOnline && <p className="text-xs text-muted-foreground">{tr("ocppCmp.ocppOffline")}</p>}
      </CardContent>
    </Card>
  );
}

function ConnectionCard({ cp, isAdmin, tr }: { cp: OcppChargePoint; isAdmin: boolean; tr: (k: string) => string }) {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ ocpp_id: "", connection_protocol: "wss", auth_required: true });
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [newPassword, setNewPassword] = useState<string | null>(null);

  const protocol = cp.connection_protocol === "ws" ? "ws" : "wss";
  const authRequired = cp.auth_required ?? true;
  const url = ocppConnectionUrl({ protocol, wssBase: getOcppWssUrl(), wsBase: getOcppWsUrl(), ocppId: cp.ocpp_id });
  const online = isChargePointOnline(cp.ws_connected, cp.last_heartbeat, undefined, cp.last_ws_pong_at);

  const copy = (text: string, label: string) => { void navigator.clipboard.writeText(text); toast({ title: label }); };

  const startEdit = () => {
    setForm({ ocpp_id: cp.ocpp_id ?? "", connection_protocol: protocol, auth_required: authRequired });
    setEditing(true);
  };

  const save = async () => {
    const ocppId = form.ocpp_id.trim();
    if (!ocppId) return;
    setSaving(true);
    const { error } = await supabase.from("charge_points")
      .update({ ocpp_id: ocppId, connection_protocol: form.connection_protocol, auth_required: form.auth_required } as any)
      .eq("id", cp.id);
    setSaving(false);
    if (error) {
      toast({ title: tr("ocppTab.saveFailed"), description: error.message, variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    toast({ title: tr("ocppTab.saved") });
    setEditing(false);
  };

  const rotate = async () => {
    setRotating(true);
    const { data, error } = await supabase.functions.invoke("ocpp-password-rotate", { body: { chargePointId: cp.id } });
    setRotating(false);
    setConfirmRotate(false);
    if (error || !data?.password) {
      toast({ title: tr("ocppTab.pwFailed"), variant: "destructive" });
      return;
    }
    queryClient.invalidateQueries({ queryKey: ["charge-points"] });
    setNewPassword(data.password as string);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>{tr("ocppTab.connection")}</CardTitle>
        {isAdmin && !editing && (
          <Button variant="outline" size="sm" onClick={startEdit}><Pencil className="h-3.5 w-3.5 mr-1" />{tr("ocppTab.edit")}</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-1">
          <Label className="text-xs text-muted-foreground">{tr("ocppTab.url")}</Label>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 break-all rounded-md bg-muted px-3 py-2 text-xs" data-testid="ocpp-url">{url}</code>
            <Button variant="outline" size="icon" className="shrink-0" onClick={() => copy(url, tr("ocppTab.urlCopied"))} aria-label={tr("ocppTab.copyUrl")}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{tr("ocppTab.urlHint")}</p>
        </div>

        {editing ? (
          <div className="space-y-4 max-w-xl">
            <div>
              <Label htmlFor="ocpp-id">{tr("ocppTab.ocppId")}</Label>
              <Input id="ocpp-id" className="font-mono" value={form.ocpp_id} onChange={(e) => setForm({ ...form, ocpp_id: e.target.value })} />
              <p className="text-xs text-muted-foreground mt-1">{tr("ocppTab.ocppIdHint")}</p>
            </div>
            <div>
              <Label htmlFor="ocpp-protocol">{tr("ocppTab.protocol")}</Label>
              <Select value={form.connection_protocol} onValueChange={(v) => setForm({ ...form, connection_protocol: v })}>
                <SelectTrigger id="ocpp-protocol" className="max-w-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="wss">{tr("ocppTab.protocolWss")}</SelectItem>
                  <SelectItem value="ws">{tr("ocppTab.protocolWs")}</SelectItem>
                </SelectContent>
              </Select>
              {form.connection_protocol === "ws" && <p className="text-xs text-destructive mt-1">{tr("ocppTab.protocolWsWarn")}</p>}
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label htmlFor="ocpp-auth">{tr("ocppTab.auth")}</Label>
                <p className="text-xs text-muted-foreground">{tr("ocppTab.authHint")}</p>
              </div>
              <Switch id="ocpp-auth" checked={form.auth_required} onCheckedChange={(v) => setForm({ ...form, auth_required: v })} />
            </div>
            {!form.auth_required && cp.ocpp_password_set && <p className="text-xs text-destructive">{tr("ocppTab.authOffWarn")}</p>}
            <div className="flex gap-2">
              <Button onClick={save} disabled={saving || !form.ocpp_id.trim()}><Save className="h-4 w-4 mr-1" />{tr("ocppTab.save")}</Button>
              <Button variant="outline" onClick={() => setEditing(false)} disabled={saving}><X className="h-4 w-4 mr-1" />{tr("ocppTab.cancel")}</Button>
            </div>
          </div>
        ) : (
          <dl className="grid grid-cols-1 sm:grid-cols-[14rem_1fr] gap-x-8 gap-y-3 text-sm max-w-2xl">
            <dt className="text-muted-foreground">{tr("ocppTab.ocppId")}</dt>
            <dd className="font-mono font-medium break-all">{cp.ocpp_id || "—"}</dd>
            <dt className="text-muted-foreground">{tr("ocppTab.protocol")}</dt>
            <dd className="font-medium">{tr(protocol === "ws" ? "ocppTab.protocolWs" : "ocppTab.protocolWss")}</dd>
            <dt className="text-muted-foreground">{tr("ocppTab.auth")}</dt>
            <dd className="font-medium">{tr(authRequired ? "ocppTab.authOn" : "ocppTab.authOff")}</dd>
            <dt className="text-muted-foreground">{tr("ocppTab.status")}</dt>
            <dd>
              <Badge variant={online ? "secondary" : "outline"} className="gap-1">
                {online ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                {tr(online ? "ocppTab.connected" : "ocppTab.disconnected")}
              </Badge>
            </dd>
            <dt className="text-muted-foreground">{tr("ocppTab.lastHeartbeat")}</dt>
            <dd className="font-medium">{when(cp.last_heartbeat)}</dd>
          </dl>
        )}

        <div className="border-t pt-4 space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="font-medium text-sm flex items-center gap-1.5"><KeyRound className="h-4 w-4" />{tr("ocppTab.password")}</p>
              <p className="text-sm text-muted-foreground" data-testid="ocpp-password-state">
                {tr(!authRequired ? "ocppTab.pwNotNeeded" : cp.ocpp_password_set ? "ocppTab.pwSet" : "ocppTab.pwMissing")}
              </p>
            </div>
            {isAdmin && (
              <Button variant="outline" onClick={() => setConfirmRotate(true)} disabled={rotating || !cp.ocpp_id}>
                <RefreshCw className="h-4 w-4 mr-1" />{tr("ocppTab.pwRotate")}
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{tr("ocppTab.pwHint")}</p>
        </div>
      </CardContent>

      <AlertDialog open={confirmRotate} onOpenChange={setConfirmRotate}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("ocppTab.pwConfirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{tr("ocppTab.pwConfirmText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rotating}>{tr("ocppTab.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); void rotate(); }} disabled={rotating}>{tr("ocppTab.pwConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={newPassword !== null} onOpenChange={(open) => { if (!open) setNewPassword(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("ocppTab.pwNewTitle")}</DialogTitle>
            <DialogDescription>{tr("ocppTab.pwNewText")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <code className="flex-1 min-w-0 break-all rounded-md bg-muted px-3 py-2 text-sm select-all" data-testid="ocpp-new-password">{newPassword}</code>
            <Button variant="outline" size="icon" className="shrink-0" onClick={() => newPassword && copy(newPassword, tr("ocppTab.pwCopied"))} aria-label={tr("ocppTab.pwCopy")}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setNewPassword(null)}>{tr("ocppTab.pwDone")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function Group({ id, title, count, open, onToggle, action, children }: {
  id: string; title: string; count: number; open: boolean; onToggle: (id: string) => void; action?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div className="border rounded-lg">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button type="button" className="flex items-center gap-2 text-sm font-medium text-left flex-1 min-w-0" onClick={() => onToggle(id)} aria-expanded={open}>
          {open ? <ChevronDown className="h-4 w-4 shrink-0" /> : <ChevronRight className="h-4 w-4 shrink-0" />}
          <span className="truncate">{title}</span>
          <Badge variant="outline" className="shrink-0">{count.toLocaleString("de-DE")}</Badge>
        </button>
        {action}
      </div>
      {open && <div className="border-t overflow-x-auto">{children}</div>}
    </div>
  );
}

function StaleBadge({ label }: { label: string }) {
  return <Badge variant="outline" className="gap-1 text-amber-600 border-amber-600/40"><TriangleAlert className="h-3 w-3" />{label}</Badge>;
}

function ValuesCard({ cp, connectors, isAdmin, tr, onRequestConfiguration }: {
  cp: OcppChargePoint; connectors: ChargePointConnector[]; isAdmin: boolean; tr: (k: string) => string; onRequestConfiguration: () => Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const [probing, setProbing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const h = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(h); }, []);

  const { data } = useQuery({
    queryKey: ["ocpp-tab-values", cp.id],
    refetchInterval: 30_000,
    queryFn: async () => {
      const [samples, caps, profiles, session] = await Promise.all([
        supabase.from("ocpp_meter_samples").select("connector_id, measurand, phase, unit, value, context, sampled_at")
          .eq("charge_point_id", cp.id).order("sampled_at", { ascending: false }).limit(400),
        supabase.from("charge_point_capabilities").select("raw_config, last_probed_at").eq("charge_point_id", cp.id).maybeSingle(),
        supabase.from("charge_point_active_profile").select("connector_id, source, profile_purpose, current_limit_a, current_limit_w, applied_at, expires_at")
          .eq("charge_point_id", cp.id).order("connector_id"),
        supabase.from("charging_sessions").select("id, connector_id, transaction_id, id_tag, start_time, energy_kwh, source")
          .eq("charge_point_id", cp.id).eq("status", "active").order("start_time", { ascending: false }),
      ]);
      return {
        samples: (samples.data ?? []) as OcppSampleRow[],
        rawConfig: caps.data?.raw_config ?? null,
        probedAt: (caps.data?.last_probed_at as string | null) ?? null,
        profiles: profiles.data ?? [],
        sessions: (session.data ?? []).filter((s: any) => (s.source ?? "ocpp") === "ocpp"),
      };
    },
  });

  const interval = useMemo(() => sampleIntervalSeconds(data?.rawConfig), [data?.rawConfig]);
  const samples = useMemo(() => latestSamples(data?.samples ?? []), [data?.samples]);
  const config = useMemo(() => configRows(data?.rawConfig), [data?.rawConfig]);
  const connectorName = (n: number | null) => {
    if (!n) return tr("ocppTab.wholeStation");
    return connectors.find((c) => c.connector_id === n)?.name || `${tr("ocppTab.connector")} ${n}`;
  };

  const probe = async () => {
    setProbing(true);
    try {
      await onRequestConfiguration();
      toast({ title: tr("ocppTab.configRequested") });
      setTimeout(() => queryClient.invalidateQueries({ queryKey: ["ocpp-tab-values", cp.id] }), 4000);
    } catch (e) {
      toast({ title: tr("ocppTab.configFailed"), description: (e as Error).message, variant: "destructive" });
    } finally {
      setProbing(false);
    }
  };

  const vendorRows = [
    [tr("ocppTab.vendor"), cp.vendor], [tr("ocppTab.model"), cp.model], [tr("ocppTab.firmware"), cp.firmware_version],
  ] as const;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tr("ocppTab.values")}</CardTitle>
        <p className="text-sm text-muted-foreground">
          {tr("ocppTab.valuesHint")} {interval ? `${tr("ocppTab.interval")}: ${num(interval, 0)} s.` : tr("ocppTab.intervalUnknown")}
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <Group id="vendor" title={tr("ocppTab.grpVendor")} count={vendorRows.filter((r) => r[1]).length} open={!!open.vendor} onToggle={toggle}>
          <Table>
            <TableBody>
              {vendorRows.map(([label, value]) => (
                <TableRow key={label}><TableCell className="text-muted-foreground w-56">{label}</TableCell><TableCell className="font-medium">{value || "—"}</TableCell></TableRow>
              ))}
            </TableBody>
          </Table>
        </Group>

        <Group id="status" title={tr("ocppTab.grpStatus")} count={connectors.length} open={!!open.status} onToggle={toggle}>
          <Table>
            <TableHeader><TableRow><TableHead>{tr("ocppTab.connector")}</TableHead><TableHead>{tr("ocppTab.value")}</TableHead><TableHead>{tr("ocppTab.at")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {connectors.length === 0 && <TableRow><TableCell colSpan={3} className="text-muted-foreground">{tr("ocppTab.empty")}</TableCell></TableRow>}
              {connectors.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{connectorName(c.connector_id)}</TableCell>
                  <TableCell className="font-mono">{c.status || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{when(c.last_status_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Group>

        <Group id="samples" title={tr("ocppTab.grpSamples")} count={samples.length} open={!!open.samples} onToggle={toggle}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("ocppTab.connector")}</TableHead><TableHead>{tr("ocppTab.measurand")}</TableHead><TableHead>{tr("ocppTab.phase")}</TableHead>
                <TableHead className="text-right">{tr("ocppTab.value")}</TableHead><TableHead>{tr("ocppTab.unit")}</TableHead><TableHead>{tr("ocppTab.at")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {samples.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">{tr("ocppTab.empty")}</TableCell></TableRow>}
              {samples.map((s) => {
                const stale = isStale(s.sampled_at, now, interval);
                return (
                  <TableRow key={`${s.connector_id}|${s.measurand}|${s.phase}`} className={stale ? "text-muted-foreground" : undefined}>
                    <TableCell>{connectorName(s.connector_id)}</TableCell>
                    <TableCell className="font-mono text-xs">{s.measurand}</TableCell>
                    <TableCell>{s.phase || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{num(Number(s.value))}</TableCell>
                    <TableCell>{s.unit || "—"}</TableCell>
                    <TableCell className="whitespace-nowrap">
                      <span className="mr-2">{when(s.sampled_at)}</span>
                      {stale && <StaleBadge label={tr("ocppTab.stale")} />}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Group>

        <Group id="profiles" title={tr("ocppTab.grpProfiles")} count={data?.profiles.length ?? 0} open={!!open.profiles} onToggle={toggle}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("ocppTab.connector")}</TableHead><TableHead>{tr("ocppTab.profileSource")}</TableHead>
                <TableHead className="text-right">{tr("ocppTab.limit")}</TableHead><TableHead>{tr("ocppTab.at")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.profiles.length ?? 0) === 0 && <TableRow><TableCell colSpan={4} className="text-muted-foreground">{tr("ocppTab.noProfiles")}</TableCell></TableRow>}
              {(data?.profiles ?? []).map((p: any) => (
                <TableRow key={`${p.connector_id}|${p.source}`}>
                  <TableCell>{connectorName(p.connector_id)}</TableCell>
                  <TableCell>{tr(`ocppTab.source.${p.source}`) === `ocppTab.source.${p.source}` ? p.source : tr(`ocppTab.source.${p.source}`)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {p.current_limit_a != null ? `${num(Number(p.current_limit_a), 1)} A` : p.current_limit_w != null ? `${num(Number(p.current_limit_w), 0)} W` : "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{when(p.applied_at)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Group>

        <Group id="session" title={tr("ocppTab.grpSession")} count={data?.sessions.length ?? 0} open={!!open.session} onToggle={toggle}>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{tr("ocppTab.connector")}</TableHead><TableHead>{tr("ocppTab.transaction")}</TableHead><TableHead>{tr("ocppTab.idTag")}</TableHead>
                <TableHead>{tr("ocppTab.start")}</TableHead><TableHead className="text-right">{tr("ocppTab.energy")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.sessions.length ?? 0) === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">{tr("ocppTab.noSession")}</TableCell></TableRow>}
              {(data?.sessions ?? []).map((s: any) => (
                <TableRow key={s.id}>
                  <TableCell>{connectorName(s.connector_id)}</TableCell>
                  <TableCell className="font-mono">{s.transaction_id ?? "—"}</TableCell>
                  <TableCell className="font-mono">{s.id_tag || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{when(s.start_time)}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(Number(s.energy_kwh ?? 0))} kWh</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Group>

        <Group
          id="config" title={tr("ocppTab.grpConfig")} count={config.length} open={!!open.config} onToggle={toggle}
          action={isAdmin ? (
            <Button variant="outline" size="sm" onClick={probe} disabled={probing || !cp.ocpp_id}>
              <RefreshCw className={`h-3.5 w-3.5 mr-1 ${probing ? "animate-spin" : ""}`} />{tr("ocppTab.configRefresh")}
            </Button>
          ) : undefined}
        >
          <p className="px-4 pt-3 text-xs text-muted-foreground">{tr("ocppTab.configAt")}: {when(data?.probedAt)}</p>
          <Table>
            <TableHeader><TableRow><TableHead>{tr("ocppTab.configKey")}</TableHead><TableHead>{tr("ocppTab.value")}</TableHead><TableHead>{tr("ocppTab.configAccess")}</TableHead></TableRow></TableHeader>
            <TableBody>
              {config.length === 0 && <TableRow><TableCell colSpan={3} className="text-muted-foreground">{tr("ocppTab.noConfig")}</TableCell></TableRow>}
              {config.map((c) => (
                <TableRow key={c.key}>
                  <TableCell className="font-mono text-xs">{c.key}</TableCell>
                  <TableCell className="font-mono text-xs break-all max-w-md">{c.value || "—"}{c.secret && <span className="ml-2 font-sans text-muted-foreground">({tr("ocppTab.hidden")})</span>}</TableCell>
                  <TableCell className="text-xs whitespace-nowrap">{tr(c.readonly ? "ocppTab.readonly" : "ocppTab.writable")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Group>
      </CardContent>
    </Card>
  );
}
