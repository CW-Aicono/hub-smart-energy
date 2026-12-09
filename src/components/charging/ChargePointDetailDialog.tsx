import { CHARGE_POINT_STATUS_META, getChargePointStatusMeta } from "@/lib/chargePointStatusPresentation";
import { useTranslation } from "@/hooks/useTranslation";
import { usesStationEnergyManagement } from "@/lib/chargePointConnection";
import { useState, useRef } from "react";
import { ChargePoint } from "@/hooks/useChargePoints";
import { useChargePointConnectors } from "@/hooks/useChargePointConnectors";
import { ChargingSession } from "@/hooks/useChargingSessions";
import { ChargerModel } from "@/hooks/useChargerModels";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Zap, PlugZap, AlertTriangle, ZapOff, WifiOff, Wifi, Camera, Trash2, Edit, Save, X, Clock, MapPin, Search, Shield, Info as InfoIcon, Settings, Eye, EyeOff, RefreshCw, Copy, Lock, Unlock, Gauge, Wrench } from "lucide-react";
import { DocumentBadge } from "@/components/documents/DocumentBadge";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ConnectorStatusGrid } from "@/components/charging/ConnectorStatusGrid";
import { format } from "date-fns";
import { fmtKwh, fmtKw, normalizeConnectorStatus, isChargePointOnline } from "@/lib/formatCharging";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { AccessControlSettings } from "@/components/charging/AccessControlSettings";
import { AutoRebootSettings } from "@/components/charging/AutoRebootSettings";
import { PowerLimitScheduler, defaultPowerLimitSchedule, type PowerLimitSchedule } from "@/components/charging/PowerLimitScheduler";
import { getOcppHost } from "@/lib/ocppEnvironment";
import { downloadSecureStorageObject } from "@/lib/secureStorage";
const OCPP_HOST = getOcppHost();

const statusConfig = CHARGE_POINT_STATUS_META;

interface Props {
  chargePoint: ChargePoint | null;
  sessions: ChargingSession[];
  vendors: string[];
  getModelsForVendor: (vendor: string) => ChargerModel[];
  isAdmin: boolean;
  onClose: () => void;
  onUpdate: (data: Partial<ChargePoint> & { id: string }) => void;
  onDelete: (id: string) => void;
}

export default function ChargePointDetailDialog({
  chargePoint: cp,
  sessions,
  vendors,
  getModelsForVendor,
  isAdmin,
  onClose,
  onUpdate,
  onDelete,
}: Props) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", ocpp_id: "", ocpp_password: "", address: "", connector_count: "1", max_power_kw: "22", vendor: "", model: "", connection_protocol: "wss" as "ws" | "wss", auth_required: true });
  const [showPassword, setShowPassword] = useState(false);
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const { connectors } = useChargePointConnectors(cp?.id ?? undefined);

  const startEdit = () => {
    if (!cp) return;
    setForm({
      name: cp.name,
      ocpp_id: cp.ocpp_id,
      ocpp_password: cp.ocpp_password || "",
      address: cp.address || "",
      connector_count: String(cp.connector_count),
      max_power_kw: String(cp.max_power_kw),
      vendor: cp.vendor || "",
      model: cp.model || "",
      connection_protocol: ((cp as any).connection_protocol === "ws" ? "ws" : "wss"),
      auth_required: (cp as any).auth_required ?? true,
    });
    setCoords({ lat: cp.latitude, lng: cp.longitude });
    setPhotoUrl(cp.photo_storage_path || cp.photo_url || null);
    setPhotoPreviewUrl(cp.photo_url || null);
    setEditing(true);
  };

  const cancelEdit = () => setEditing(false);

  const saveEdit = () => {
    if (!cp) return;
    onUpdate({
      id: cp.id,
      name: form.name,
      ocpp_id: form.ocpp_id,
      ocpp_password: form.auth_required && form.ocpp_password ? form.ocpp_password : null,
      address: form.address || null,
      latitude: coords.lat,
      longitude: coords.lng,
      connector_count: parseInt(form.connector_count) || 1,
      max_power_kw: Math.max(0.1, parseFloat(form.max_power_kw) || 22),
      vendor: form.vendor || null,
      model: form.model || null,
      photo_url: photoUrl,
      connection_protocol: form.connection_protocol,
      auth_required: form.auth_required,
    } as any);
    setEditing(false);
  };

  const generatePassword = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    let pw = "";
    const arr = new Uint32Array(24);
    crypto.getRandomValues(arr);
    for (let i = 0; i < 24; i++) pw += chars[arr[i] % chars.length];
    setForm((f) => ({ ...f, ocpp_password: pw }));
    setShowPassword(true);
  };

  const geocodeAddress = async () => {
    if (!form.address.trim()) return;
    setGeocoding(true);
    try {
      const query = encodeURIComponent(form.address);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${query}&limit=1`,
        { headers: { "Accept-Language": "de", "User-Agent": "SmartEnergyHub/1.0" } }
      );
      const data = await res.json();
      if (data.length > 0) {
        const lat = parseFloat(data[0].lat);
        const lng = parseFloat(data[0].lon);
        setCoords({ lat, lng });
        toast({ title: "Koordinaten ermittelt", description: `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
      } else {
        toast({ title: "Adresse nicht gefunden", variant: "destructive" });
      }
    } catch {
      toast({ title: "Geocoding-Fehler", variant: "destructive" });
    } finally {
      setGeocoding(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !cp) return;
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `charge-points/${cp.id}/${crypto.randomUUID()}.${ext}`;

      const { error } = await supabase.storage
        .from("meter-photos")
        .upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;

      const previewUrl = await downloadSecureStorageObject("meter-photos", path);
      setPhotoUrl(path);
      setPhotoPreviewUrl(previewUrl);
      onUpdate({ id: cp.id, photo_url: path } as any);
      toast({ title: "Foto hochgeladen", description: "Das Foto wurde gespeichert." });
    } catch (err: any) {
      console.error("Charge point photo upload failed:", err);
      toast({ title: "Upload fehlgeschlagen", description: err?.message ?? "Unbekannter Fehler", variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  if (!cp) return null;

  const cpOnline = isChargePointOnline(cp.ws_connected, cp.last_heartbeat, undefined, (cp as any).last_ws_pong_at);
  const cfg = getChargePointStatusMeta(normalizeConnectorStatus(cp.status, cpOnline));
  const StatusIcon = cfg.icon;
  const cpSessions = sessions
    .filter((s) => s.charge_point_id === cp.id)
    .slice(0, 5);
  const currentPhoto = editing ? (photoPreviewUrl || (photoUrl?.startsWith("http") ? photoUrl : null)) : cp.photo_url;
  const isInGroup = !!cp.group_id;

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DialogTitle className="text-xl">{cp.name}</DialogTitle>
              {cp.ws_connected ? (
                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 text-xs gap-1">
                  <Wifi className="h-3 w-3" /> WS Online
                </Badge>
              ) : (
                <Badge className="bg-muted text-muted-foreground border-muted text-xs gap-1">
                  <WifiOff className="h-3 w-3" /> WS Offline
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2">
              <DocumentBadge scope="charge_point" scopeId={cp.id} label={cp.name} />
              <Badge variant={cfg.variant} className="ml-2">
                <StatusIcon className="h-3 w-3 mr-1" />
                {t(cfg.labelKey)}
              </Badge>
            </div>
          </div>
        </DialogHeader>

        <Tabs defaultValue="details">
          <TabsList className="w-full">
            <TabsTrigger value="details" className="flex-1 text-xs">Details</TabsTrigger>
            <TabsTrigger value="energy" className="flex-1 gap-1.5 text-xs"><Gauge className="h-3.5 w-3.5" />Energie</TabsTrigger>
            <TabsTrigger value="access" className="flex-1 gap-1.5 text-xs"><Shield className="h-3.5 w-3.5" />Zugang</TabsTrigger>
            <TabsTrigger value="sessions" className="flex-1 gap-1.5 text-xs"><Clock className="h-3.5 w-3.5" />Ladevorgänge</TabsTrigger>
            <TabsTrigger value="maintenance" className="flex-1 gap-1.5 text-xs"><Wrench className="h-3.5 w-3.5" />Wartung</TabsTrigger>
          </TabsList>

          <TabsContent value="details" className="mt-4 space-y-4">
            {/* Photo */}
            <div className="relative w-full h-48 bg-muted rounded-lg overflow-hidden flex items-center justify-center">
              {currentPhoto ? (
                <img src={currentPhoto} alt={cp.name} className="object-cover w-full h-full" />
              ) : (
                <div className="text-muted-foreground flex flex-col items-center gap-2">
                  <Camera className="h-10 w-10" />
                  <span className="text-sm">Kein Foto vorhanden</span>
                </div>
              )}
              {editing && (
                <div className="absolute bottom-2 right-2 flex gap-1">
                  <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={uploading}>
                    {uploading ? "Lädt…" : "Foto hochladen"}
                  </Button>
                  {photoUrl && (
                    <Button size="sm" variant="destructive" onClick={() => setPhotoUrl(null)}>
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  )}
                  <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                </div>
              )}
            </div>

            {/* Connector Status */}
            {connectors.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Anschluss-Status</p>
                <ConnectorStatusGrid connectors={connectors} wsConnected={cpOnline} lastHeartbeat={cp?.last_heartbeat ?? null} />
              </div>
            )}

            {/* Details */}
            {editing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                  <div><Label>OCPP-ID</Label><Input value={form.ocpp_id} onChange={(e) => setForm({ ...form, ocpp_id: e.target.value })} /></div>
                </div>
                <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                  <p className="text-sm font-medium flex items-center gap-2"><Shield className="h-4 w-4" /> Verbindungs-Konfiguration</p>
                  <div>
                    <Label className="text-xs">Protokoll</Label>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, connection_protocol: "wss" })}
                        className={`flex items-center gap-2 p-2 border rounded-md text-sm ${form.connection_protocol === "wss" ? "border-primary bg-primary/10" : "border-border"}`}
                      >
                        <Lock className="h-4 w-4" /> wss:// (empfohlen)
                      </button>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, connection_protocol: "ws" })}
                        className={`flex items-center gap-2 p-2 border rounded-md text-sm ${form.connection_protocol === "ws" ? "border-primary bg-primary/10" : "border-border"}`}
                      >
                        <Unlock className="h-4 w-4" /> ws:// (unverschlüsselt)
                      </button>
                    </div>
                    {form.connection_protocol === "ws" && (
                      <p className="text-xs text-destructive mt-1">⚠ Unverschlüsselt – nur für Wallboxen ohne TLS.</p>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm">Passwort-geschützt (Basic Auth)</Label>
                      <p className="text-xs text-muted-foreground">Aus, wenn die Wallbox keine Passwort-Eingabe unterstützt.</p>
                    </div>
                    <Switch
                      checked={form.auth_required}
                      onCheckedChange={(v) => setForm({ ...form, auth_required: v, ocpp_password: v ? form.ocpp_password : "" })}
                    />
                  </div>
                  {form.auth_required && (
                    <div>
                      <Label className="text-xs">OCPP-Passwort (Basic Auth)</Label>
                      <div className="flex gap-2">
                        <Input
                          type={showPassword ? "text" : "password"}
                          value={form.ocpp_password}
                          onChange={(e) => setForm({ ...form, ocpp_password: e.target.value })}
                          placeholder="z.B. 24-stelliges Zufallspasswort"
                          className="flex-1 font-mono text-xs"
                          autoComplete="new-password"
                        />
                        <Button type="button" variant="outline" size="icon" onClick={() => setShowPassword((v) => !v)} title={showPassword ? "Verbergen" : "Anzeigen"}>
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </Button>
                        <Button type="button" variant="outline" size="icon" onClick={generatePassword} title="Sicheres Passwort generieren">
                          <RefreshCw className="h-4 w-4" />
                        </Button>
                        {form.ocpp_password && (
                          <Button type="button" variant="outline" size="icon" onClick={() => { navigator.clipboard.writeText(form.ocpp_password); toast({ title: "Passwort kopiert" }); }} title="Kopieren">
                            <Copy className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                  <Alert className="py-2">
                    <InfoIcon className="h-3.5 w-3.5" />
                    <AlertDescription className="text-xs">
                      Falls die Wallbox ein Server-Zertifikat verlangt: <strong>„Amazon Root CA 1"</strong> oder <strong>„Let's Encrypt R3"</strong> wählen.
                    </AlertDescription>
                  </Alert>
                </div>
                <div>
                  <Label>Adresse / Standort</Label>
                  <div className="flex gap-2">
                    <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="z.B. Musterstraße 1, 12345 Berlin" className="flex-1" />
                    <Button variant="outline" size="icon" onClick={geocodeAddress} disabled={geocoding || !form.address.trim()}>
                      <Search className="h-4 w-4" />
                    </Button>
                  </div>
                  {coords.lat && coords.lng && (
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                      <MapPin className="h-3 w-3" /> {coords.lat.toFixed(5)}, {coords.lng.toFixed(5)}
                    </p>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div><Label>Anschlüsse</Label><Input type="number" min="1" value={form.connector_count} onChange={(e) => setForm({ ...form, connector_count: e.target.value })} /></div>
                  <div><Label>Max. Leistung (kW)</Label><Input type="number" min="0.1" step="0.1" value={form.max_power_kw} onChange={(e) => { const v = e.target.value; if (v === "" || parseFloat(v) >= 0) setForm({ ...form, max_power_kw: v }); }} /></div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Hersteller</Label>
                    {vendors.length > 0 ? (
                      <Select value={form.vendor} onValueChange={(v) => setForm({ ...form, vendor: v, model: "" })}>
                        <SelectTrigger><SelectValue placeholder="Hersteller wählen" /></SelectTrigger>
                        <SelectContent>{vendors.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : (
                      <Input value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
                    )}
                  </div>
                  <div>
                    <Label>Modell</Label>
                    {form.vendor && getModelsForVendor(form.vendor).length > 0 ? (
                      <Select value={form.model} onValueChange={(v) => setForm({ ...form, model: v })}>
                        <SelectTrigger><SelectValue placeholder="Modell wählen" /></SelectTrigger>
                        <SelectContent>{getModelsForVendor(form.vendor).map((m) => <SelectItem key={m.id} value={m.model}>{m.model}</SelectItem>)}</SelectContent>
                      </Select>
                    ) : (
                      <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} placeholder={form.vendor ? "Kein hinterlegtes Modell" : "Erst Hersteller wählen"} />
                    )}
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <Button variant="outline" onClick={cancelEdit}><X className="h-4 w-4 mr-1" />Abbrechen</Button>
                  <Button onClick={saveEdit} disabled={!form.name}><Save className="h-4 w-4 mr-1" />Speichern</Button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
                  <div><span className="text-muted-foreground">OCPP-ID:</span> <span className="font-mono">{cp.ocpp_id}</span></div>
                  <div><span className="text-muted-foreground">Standort:</span> {cp.address || "—"}</div>
                  <div><span className="text-muted-foreground">Hersteller:</span> {cp.vendor || "—"}</div>
                  <div><span className="text-muted-foreground">Modell:</span> {cp.model || "—"}</div>
                  <div><span className="text-muted-foreground">Anschlüsse:</span> {cp.connector_count}</div>
                  <div><span className="text-muted-foreground">Max. Leistung:</span> {fmtKw(cp.max_power_kw)}</div>
                  <div><span className="text-muted-foreground">Firmware:</span> {cp.firmware_version || "—"}</div>
                  <div><span className="text-muted-foreground">Letzte OCPP-Nachricht:</span> {cp.last_heartbeat ? format(new Date(cp.last_heartbeat), "dd.MM.yyyy HH:mm") : "—"}</div>
                  <div><span className="text-muted-foreground">WS-Verbindung:</span> {cp.ws_connected ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">Online{cp.ws_connected_since ? ` seit ${format(new Date(cp.ws_connected_since), "dd.MM. HH:mm")}` : ""}</span>
                  ) : (
                    <span className="text-muted-foreground">Offline</span>
                  )}</div>
                  {cp.latitude && cp.longitude && (
                    <div className="col-span-2 flex items-center gap-1 text-muted-foreground">
                      <MapPin className="h-3 w-3" /> {cp.latitude.toFixed(5)}, {cp.longitude.toFixed(5)}
                    </div>
                  )}
                </div>

                {/* OCPP Connection URLs */}
                <Separator />
                <div className="space-y-2">
                  <p className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
                    <Wifi className="h-3.5 w-3.5" /> Verbindungs-URLs für Wallbox
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-start gap-2">
                      <Badge variant="outline" className="text-[10px] mt-0.5 shrink-0">wss://</Badge>
                      <code className="text-xs break-all text-muted-foreground font-mono bg-muted px-2 py-1 rounded">
                        wss://{OCPP_HOST}/{cp.ocpp_id}
                      </code>
                    </div>
                    <div className="flex items-start gap-2">
                      <Badge variant="outline" className="text-[10px] mt-0.5 shrink-0 border-amber-500/50 text-amber-600 dark:text-amber-400">ws://</Badge>
                      <code className="text-xs break-all text-muted-foreground font-mono bg-muted px-2 py-1 rounded">
                        ws://{OCPP_HOST}/{cp.ocpp_id}
                      </code>
                    </div>
                    <p className="text-[11px] text-muted-foreground/70">
                      <span className="font-medium">wss://</span> für neue Wallboxen (TLS-verschlüsselt) · <span className="font-medium">ws://</span> für ältere Wallboxen ohne TLS-Support
                    </p>
                  </div>
                </div>

                {isAdmin && (
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" onClick={startEdit}><Edit className="h-4 w-4 mr-1" />Bearbeiten</Button>
                    <Button variant="destructive" onClick={() => { onDelete(cp.id); onClose(); }}><Trash2 className="h-4 w-4 mr-1" />Löschen</Button>
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* Energy Tab */}
          <TabsContent value="energy" className="mt-4">
            {usesStationEnergyManagement(cp as any) ? (
              <div className="p-4 border rounded-lg bg-muted/30">
                <p className="text-sm text-muted-foreground flex items-center gap-2">
                  <InfoIcon className="h-4 w-4 shrink-0" />
                  {t("ems.dialogHint" as any)}
                </p>
              </div>
            ) : isInGroup ? (
              <div className="p-4 border rounded-lg bg-muted/30 space-y-2">
                <p className="text-sm font-medium flex items-center gap-2">
                  <InfoIcon className="h-4 w-4 text-muted-foreground" />
                  Dieser Ladepunkt ist einer Gruppe zugewiesen.
                </p>
                <p className="text-sm text-muted-foreground">
                  Energiemanagement (Leistungsbegrenzung, Lastmanagement, PV-Überschuss, Günstig-Laden) wird über die Gruppe konfiguriert.
                </p>
              </div>
            ) : (
              <PowerLimitScheduler
                value={(cp.power_limit_schedule as PowerLimitSchedule) || defaultPowerLimitSchedule}
                onChange={(v) => onUpdate({ id: cp.id, power_limit_schedule: v } as any)}
                onSave={() => toast({ title: "Leistungsbegrenzung gespeichert" })}
                disabled={!isAdmin}
                maxPowerKw={cp.max_power_kw}
              />
            )}
          </TabsContent>

          {/* Access Control Tab */}
          <TabsContent value="access" className="mt-4">
            {isInGroup ? (
              <div className="p-4 border rounded-lg bg-muted/30 space-y-2">
                <p className="text-sm font-medium flex items-center gap-2">
                  <InfoIcon className="h-4 w-4 text-muted-foreground" />
                  Dieser Ladepunkt ist einer Gruppe zugewiesen.
                </p>
                <p className="text-sm text-muted-foreground">
                  Die Zugangssteuerung wird über die Gruppeneinstellungen gesteuert. Individuelle Einstellungen sind deaktiviert.
                </p>
              </div>
            ) : (
              <AccessControlSettings
                entityType="chargepoint"
                entityId={cp.id}
                settings={cp.access_settings || { free_charging: false, user_group_restriction: false, max_charging_duration_min: 0 }}
                isAdmin={isAdmin}
                onSave={(s) => onUpdate({ id: cp.id, access_settings: s } as any)}
              />
            )}
          </TabsContent>

          {/* Sessions Tab */}
          <TabsContent value="sessions" className="mt-4">
            {cpSessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Keine Ladevorgänge vorhanden.</p>
            ) : (
              <div className="space-y-2">
                {cpSessions.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="p-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium">{format(new Date(s.start_time), "dd.MM.yyyy HH:mm")}</span>
                        {s.stop_time && (
                          <span className="text-muted-foreground"> – {format(new Date(s.stop_time), "HH:mm")}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span>{fmtKwh(s.energy_kwh)}</span>
                        <Badge variant={s.status === "active" ? "secondary" : "outline"} className="text-xs">
                          {s.status === "active" ? "Lädt" : "Beendet"}
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Maintenance Tab */}
          <TabsContent value="maintenance" className="mt-4">
            <AutoRebootSettings
              chargePoint={cp}
              isAdmin={isAdmin}
              onSave={(patch) => onUpdate({ id: cp.id, ...patch } as any)}
            />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
