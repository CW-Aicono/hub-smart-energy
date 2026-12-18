import { useChargePointLivePower } from "@/hooks/useChargePointLivePower";
import { totalConnectorPower } from "@/lib/chargePointLivePower";
import { CHARGE_POINT_STATUS_META } from "@/lib/chargePointStatusPresentation";
import { canUnlockConnector } from "@/lib/chargerTemplates";
import { useState, useMemo, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import { useTranslation } from "@/hooks/useTranslation";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { useChargePoints, ChargePoint } from "@/hooks/useChargePoints";
import { useChargerModels } from "@/hooks/useChargerModels";
import { useChargingSessions, useIdTagResolver } from "@/hooks/useChargingSessions";
import { useTenant } from "@/hooks/useTenant";
import { useTasks } from "@/hooks/useTasks";
import { useChargePointGroups } from "@/hooks/useChargePointGroups";
import { useLocations } from "@/hooks/useLocations";
import { useMeters } from "@/hooks/useMeters";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ElmiStorageControlCard from "@/components/charging/ElmiStorageControlCard";
import LoxoneLiveSourceCard, { LoxoneLiveValues } from "@/components/charging/LoxoneLiveSourceCard";
import { useLoxoneChargePointLive } from "@/hooks/useLoxoneChargePointLive";
import { AutoRebootSettings } from "@/components/charging/AutoRebootSettings";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import {
  ArrowLeft, Zap, PlugZap, AlertTriangle, ZapOff, WifiOff, Camera,
  Trash2, Save, X, MapPin, Search, MoreHorizontal, RefreshCw, Play,
  Square, Unlock, Power, Wrench, CheckCircle, Clock, BarChart3, Info, Settings,
  Shield, Bell, BatteryCharging, Users, Calendar, Timer, Gauge, ExternalLink,
  Eye, EyeOff, Copy, Activity, Radio
} from "lucide-react";
import { useOcppLiveData, useOcppCapabilities } from "@/hooks/useOcppLiveData";
import { LiveDataPanel } from "@/components/charging/LiveDataPanel";
import { UtilizationHeatmap } from "@/components/charging/UtilizationHeatmap";
import { RoiCard } from "@/components/charging/RoiCard";
import { useChargingTariffs } from "@/hooks/useChargingTariffs";
import { format, subDays, isAfter } from "date-fns";
import { de } from "date-fns/locale";
import { fmtKwh, fmtKw, fmtNum, normalizeConnectorStatus, isChargePointOnline } from "@/lib/formatCharging";
import { mapOcppRejectMessage } from "@/lib/ocppErrorMessages";
import { supabase } from "@/integrations/supabase/client";
import { useOcppMeterValue } from "@/hooks/useOcppMeterValue";
import { useChargePointConnectors } from "@/hooks/useChargePointConnectors";
import { ConnectorStatusGrid } from "@/components/charging/ConnectorStatusGrid";
import { visibleChargePointTabs, usesStationEnergyManagement, isElmiChargePoint, chargePointConnection, sessionsFromModbus, connectorStateSource, stationConnection } from "@/lib/chargePointConnection";
import StationConnectionSetting from "@/components/charging/StationConnectionSetting";
import OcppStaticLimitCard from "@/components/charging/OcppStaticLimitCard";
import StationTemplateSetting from "@/components/charging/StationTemplateSetting";
import { energyViewOf, stationTemplateOf } from "../../supabase/functions/_shared/stationTemplates";
import StationEnergySetup from "@/components/charging/StationEnergySetup";
import { useChargePointStability } from "@/hooks/useChargePointStability";
import { useChargePointDailyUptime } from "@/hooks/useChargePointDailyUptime";
import OcppTab from "@/components/charging/OcppTab";
import ChargePointQrCode from "@/components/charging/ChargePointQrCode";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, Cell } from "recharts";
import { PowerLimitScheduler, PowerLimitSchedule, defaultPowerLimitSchedule } from "@/components/charging/PowerLimitScheduler";
import SingleChargePointMap from "@/components/charging/SingleChargePointMap";
import { AccessControlSettings, AccessSettings } from "@/components/charging/AccessControlSettings";
import ChargePointSolarChargingConfig from "@/components/charging/ChargePointSolarChargingConfig";
import ChargingModePanel from "@/components/charging/ChargingModePanel";
import UsageTypeSetting, { UsageTypeBadge, usageTypeOf } from "@/components/charging/UsageTypeSetting";
import { availableChargingModes, sampleIntervalTooSlow } from "@/lib/chargingMode";
import ModbusInstancePanel from "@/components/charging/ModbusInstancePanel";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EichrechtTab } from "@/components/charging/EichrechtTab";
import { ChargePointEichrechtForm } from "@/components/charging/ChargePointEichrechtForm";
import { ChargePointFirmwareCard } from "@/components/charging/ChargePointFirmwareCard";
import { ShieldCheck } from "lucide-react";
import { downloadSecureStorageObject } from "@/lib/secureStorage";


const STATUS_KEYS = CHARGE_POINT_STATUS_META;

const ChargePointDetail = () => {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isAdmin } = useUserRole();
  const { tenant } = useTenant();
  const { chargePoints, updateChargePoint, deleteChargePoint } = useChargePoints();
  const { groups, assignChargePointToGroup } = useChargePointGroups();
  const { meters } = useMeters();
  const { locations } = useLocations();
  const { createTask } = useTasks();
  const { sessions } = useChargingSessions(id);
  const { tariffs } = useChargingTariffs();
  const defaultSalePrice = useMemo(() => {
    const t = (tariffs ?? []).find((x: any) => x.is_default) ?? (tariffs ?? [])[0];
    return Number(t?.price_per_kwh ?? 0.5);
  }, [tariffs]);
  const resolveTag = useIdTagResolver();
  const { vendors: knownVendors, getModelsForVendor } = useChargerModels();

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: "", address: "", connector_count: "1", max_power_kw: "22", vendor: "", model: "", connector_type: "Type2", rfid_read_mode: "raw", location_id: "__none__" });
  const CONNECTOR_OPTIONS = [
    { value: "Type2", label: "Typ 2" },
    { value: "CCS", label: "CCS" },
    { value: "CHAdeMO", label: "CHAdeMO" },
    { value: "Other", label: "Sonstige" },
  ];
  const toggleConnectorType = (val: string) => {
    const current = form.connector_type ? form.connector_type.split(",").filter(Boolean) : [];
    const next = current.includes(val) ? current.filter((v) => v !== val) : [...current, val];
    setForm({ ...form, connector_type: next.join(",") });
  };
  const formatConnectorTypes = (ct: string) => {
    const map: Record<string, string> = { Type2: "Typ 2", CCS: "CCS", CHAdeMO: "CHAdeMO", Other: "Sonstige" };
    return ct.split(",").filter(Boolean).map((v) => map[v] || v).join(", ");
  };
  const [coords, setCoords] = useState<{ lat: number | null; lng: number | null }>({ lat: null, lng: null });
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [statsPeriod, setStatsPeriod] = useState("7");
  const [ocmfSessionId, setOcmfSessionId] = useState<string | null>(null);
  const [remoteLoading, setRemoteLoading] = useState<string | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [powerLimit, setPowerLimit] = useState<PowerLimitSchedule | null>(null);
  const [savingPowerLimit, setSavingPowerLimit] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [selectedConnectorId, setSelectedConnectorId] = useState<number>(1);

  useEffect(() => { window.scrollTo(0, 0); }, [id]);

  const cp = chargePoints.find((c) => c.id === id);
  const currentPhotoUrl = photoPreviewUrl || cp?.photo_url || null;
  const liveData = useOcppLiveData(cp?.id);
  const ocppConnectorPower = useChargePointLivePower(cp ? [cp] : []);
  const loxoneLive = useLoxoneChargePointLive(cp ? [cp as any] : []).get(cp?.id ?? "");
  const { capabilities: ocppCapabilities, loading: capsLoading } = useOcppCapabilities(cp?.id);
  const probeTriggeredRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const path = cp?.photo_storage_path || cp?.photo_url || null;

    if (!path) {
      setPhotoPreviewUrl(null);
      return;
    }

    if (path.startsWith("blob:") || /^https?:\/\//i.test(path)) {
      setPhotoPreviewUrl(path);
      return;
    }

    downloadSecureStorageObject("meter-photos", path).then((url) => {
      if (!cancelled) setPhotoPreviewUrl(url);
    });

    return () => { cancelled = true; };
  }, [cp?.id, cp?.photo_storage_path, cp?.photo_url]);

  const cpGroup = cp?.group_id ? groups.find((g) => g.id === cp.group_id) ?? null : null;
  // Was der Reiter „Energie“ zeigt, bestimmt die Vorlage der Station zusammen mit der Anbindung.
  const energyView = energyViewOf(cp as any);
  const ocppMeter = useOcppMeterValue(cp?.ocpp_id);
  const { connectors, reorderConnectors } = useChargePointConnectors(cp?.id);
  const queryClient = useQueryClient();
  // Sendet die Wallbox ihre Messwerte seltener als alle 60 s, erhöht der PV-Regler die Leistung nie.
  const { data: slowSamples = false } = useQuery({
    queryKey: ["charge-point-sample-interval", id],
    enabled: !!id,
    queryFn: async () => {
      const { data } = await supabase.from("charge_point_capabilities").select("raw_config").eq("charge_point_id", id!).maybeSingle();
      return sampleIntervalTooSlow(data?.raw_config);
    },
  });
  type CpEnergyShape = {
    dynamic_load_management?: boolean;
    pv_surplus_charging?: boolean;
    cheap_charging_mode?: boolean;
    dlm?: {
      enabled: boolean;
      limit_kw: number | null;
      reference_meter_id: string | null;
    };
    cheap_charging?: {
      enabled: boolean;
      max_price_eur_mwh: number;
      limit_kw: number;
      use_fallback_window: boolean;
      fallback_time_from: string;
      fallback_time_to: string;
    };
  };
  const [energyOverlay, setEnergyOverlay] = useState<CpEnergyShape | null>(null);
  const dbEnergyForEffect = (cp as any)?.energy_settings as CpEnergyShape | undefined;
  useEffect(() => {
    if (energyOverlay && JSON.stringify(dbEnergyForEffect ?? {}) === JSON.stringify(energyOverlay)) {
      setEnergyOverlay(null);
    }
  }, [dbEnergyForEffect, energyOverlay]);

  // Sync powerLimit state from cp when cp loads or changes
  const cpPowerLimit = (cp as any)?.power_limit_schedule as PowerLimitSchedule | null | undefined;
  if (powerLimit === null && cpPowerLimit !== undefined) {
    setPowerLimit(cpPowerLimit ?? defaultPowerLimitSchedule);
  }

  const handleSavePowerLimit = async () => {
    if (!cp || !powerLimit) return;
    setSavingPowerLimit(true);
    try {
      const { error } = await supabase
        .from("charge_points")
        .update({ power_limit_schedule: powerLimit as any })
        .eq("id", cp.id);
      if (error) throw error;
      toast({ title: "Leistungsbegrenzung gespeichert" });
    } catch (e: any) {
      toast({ title: "Fehler", description: e.message, variant: "destructive" });
    } finally {
      setSavingPowerLimit(false);
    }
  };

  // Auto-create fault task when status changes to faulted/offline
  const prevStatusRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!cp || !tenant?.id) return;

    const prevStatus = prevStatusRef.current;
    // Modbus/Loxone: maßgeblich ist der Heartbeat bzw. Miniserver-Stand, nicht der OCPP-Status.
    const viaLoxone = (cp as any).data_source === "loxone";
    if (viaLoxone && (!loxoneLive || loxoneLive.status === "unknown")) return;
    const currStatus = viaLoxone ? (loxoneLive!.status === "offline" ? "offline" : "ok") : cp.status;

    // Only trigger when status *changes into* faulted/offline (not on initial mount)
    const isFaultState = currStatus === "faulted" || currStatus === "offline";
    const wasOk = prevStatus !== undefined && prevStatus !== "faulted" && prevStatus !== "offline";

    prevStatusRef.current = currStatus;

    if (!isFaultState || !wasOk) return;

    // Duplicate guard: don't create if an open task already exists for this charge point
    supabase
      .from("tasks")
      .select("id")
      .eq("tenant_id", tenant.id)
      .eq("source_id", cp.id)
      .eq("source_type", "charging")
      .in("status", ["open", "in_progress"])
      .limit(1)
      .then(({ data }) => {
        if (data && data.length > 0) return;
        const statusLabel = currStatus === "faulted" ? "Störung (Faulted)" : "Verbindung getrennt (Offline)";
        const detail = viaLoxone
          ? (loxoneLive?.offlineReason === "heartbeat" ? "Keine Heartbeat-Rückmeldung von der Ladestation" : "Miniserver-Stand veraltet oder nicht vorhanden")
          : cp.last_heartbeat
          ? `Letzte OCPP-Nachricht: ${format(new Date(cp.last_heartbeat), "dd.MM.yyyy HH:mm", { locale: de })}`
          : "Keine OCPP-Nachricht empfangen";
        createTask.mutate({
          title: `Störung an Ladesäule: ${cp.name}`,
          description: `Status: ${statusLabel}\n${detail}${viaLoxone ? "" : `\nOCPP-ID: ${cp.ocpp_id}`}${cp.address ? `\nStandort: ${cp.address}` : ""}`,
          priority: currStatus === "faulted" ? "high" : "medium",
          source_type: "charging",
          source_id: cp.id,
          source_label: cp.name,
        });
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp?.status, cp?.id, tenant?.id, loxoneLive?.status]);

  // Auto-Probe: wenn noch keine Capabilities ermittelt wurden, einmalig
  // GetConfiguration anstoßen, sobald die Wallbox online ist.
  // Ausnahme: ältere wallbe BF-01.04.x (Smart Charge Control) trennt nach
  // GetConfiguration die WebSocket-Verbindung — Auto-Probe deshalb sperren.
  useEffect(() => {
    if (!cp?.ocpp_id || capsLoading || probeTriggeredRef.current) return;
    if ((cp as any).data_source === "loxone") return;
    if (ocppCapabilities) return;
    const online = isChargePointOnline((cp as any).ws_connected, cp.last_heartbeat, undefined, (cp as any).last_ws_pong_at);
    if (!online) return;
    const vendor = String((cp as any).vendor ?? "").trim().toLowerCase();
    const model = String((cp as any).model ?? "").trim().toLowerCase();
    const fw = String((cp as any).firmware_version ?? "").trim().toLowerCase();
    const isLegacyWallbe =
      vendor === "wallbe" && (fw.startsWith("bf-01.04") || model.includes("smart charge control"));
    if (isLegacyWallbe) {
      probeTriggeredRef.current = true; // dauerhaft unterdrücken
      return;
    }
    probeTriggeredRef.current = true;
    callOcppCommand("GetConfiguration", { chargePointId: cp.ocpp_id }).catch(() => {
      probeTriggeredRef.current = false;
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cp?.ocpp_id, cp?.last_heartbeat, capsLoading, ocppCapabilities]);


  // Stats calculations
  const periodDays = parseInt(statsPeriod);
  const cutoff = subDays(new Date(), periodDays);
  const periodSessions = sessions.filter((s) => isAfter(new Date(s.start_time), cutoff));
  const totalKwh = periodSessions.reduce((sum, s) => sum + s.energy_kwh, 0);
  const sessionCount = periodSessions.length;
  const successRate = sessionCount > 0
    ? (periodSessions.filter((s) => s.status === "completed" || s.energy_kwh > 0).length / sessionCount * 100)
    : 0;

  // Stabilitätsbewertung: rollierende 30-Tage-Statistik aus charge_point_uptime_snapshots.
  // null = noch nie verbunden (keine Snapshots).
  const { data: uptimePercent = null } = useChargePointStability(cp?.id, 30);

  // Reale Tages-Online-Quote aus 5-Min-Snapshots (charge_point_uptime_snapshots).
  const { data: dailyUptime } = useChargePointDailyUptime(cp?.id, periodDays);

  // Daily chart data – kombiniert reale Online-Snapshots mit Ladezeit aus Sessions.
  const chartData = useMemo(() => {
    const days: { day: string; date: string; available: number; charging: number; error: number; noData: number }[] = [];
    for (let i = periodDays - 1; i >= 0; i--) {
      const d = subDays(new Date(), i);
      const dayLabel = format(d, "EEE", { locale: de });
      const dateLabel = format(d, "d. MMM", { locale: de });
      const dateStr = format(d, "yyyy-MM-dd");

      const uptimeBucket = dailyUptime?.find((u) => u.date === dateStr);
      const hasSnapshots = !!uptimeBucket && uptimeBucket.total > 0;

      if (!hasSnapshots) {
        // Keine Snapshots → grauer "no data" Balken statt fälschlich grün.
        days.push({ day: dayLabel, date: dateLabel, available: 0, charging: 0, error: 0, noData: 100 });
        continue;
      }

      const onlinePct = (uptimeBucket!.online / uptimeBucket!.total) * 100;
      const offlinePct = 100 - onlinePct;

      // Charging-Anteil aus Sessions (in Minuten des Tages, capped auf onlinePct).
      const daySessions = periodSessions.filter(
        (s) => format(new Date(s.start_time), "yyyy-MM-dd") === dateStr,
      );
      const minutesInDay = 24 * 60;
      const chargingMinutes = daySessions.reduce((sum, s) => {
        const start = new Date(s.start_time);
        const end = s.stop_time ? new Date(s.stop_time) : new Date();
        const dayStart = new Date(dateStr + "T00:00:00");
        const dayEnd = new Date(dateStr + "T23:59:59.999");
        const effectiveStart = start < dayStart ? dayStart : start;
        const effectiveEnd = end > dayEnd ? dayEnd : end;
        if (effectiveEnd <= effectiveStart) return sum;
        return sum + (effectiveEnd.getTime() - effectiveStart.getTime()) / 60000;
      }, 0);
      const chargingPct = Math.min(onlinePct, (chargingMinutes / minutesInDay) * 100);
      const availablePct = Math.max(0, onlinePct - chargingPct);

      days.push({
        day: dayLabel,
        date: dateLabel,
        available: availablePct,
        charging: chargingPct,
        error: offlinePct,
        noData: 0,
      });
    }
    return days;
  }, [periodSessions, periodDays, dailyUptime]);

  if (authLoading) return null;
  if (!user) return <Navigate to="/auth" replace />;
  if (!cp && chargePoints.length > 0) return <Navigate to="/charging/points" replace />;
  if (!cp) return null;

  // Status-Lookup case-insensitiv (DB liefert "Available" mit Großbuchstabe direkt von OCPP)
  // Über Loxone angebundene Station: Erreichbarkeit und Zustand aus den Miniserver-Sensoren.
  // Modbus + OCPP an AICONO: der Zustand kommt aus OCPP, solange die Station per OCPP verbunden ist; sonst ersatzweise aus Modbus.
  const ocppOnline = isChargePointOnline(cp.ws_connected, cp.last_heartbeat, undefined, (cp as any).last_ws_pong_at);
  const stateSource = connectorStateSource(cp as any, ocppOnline);
  const stateLive = stateSource === "modbus" ? loxoneLive : undefined;
  const bothConnections = stationConnection(cp as any) === "modbus_ocpp_aicono";
  const cpOnline = stateLive ? stateLive.online : ocppOnline;
  const selectedConnector = connectors.find((connector) => connector.connector_id === selectedConnectorId);
  const normalizedStatus = stateLive ? stateLive.status : normalizeConnectorStatus(selectedConnector?.status ?? cp.status, cpOnline);
  const cfg = STATUS_KEYS[normalizedStatus as keyof typeof STATUS_KEYS] || STATUS_KEYS.offline;
  const StatusIcon = cfg.icon;

  // Verbindungsart: Modbus-/Loxone-Ladepunkte arbeiten ohne OCPP.
  const isLoxone = (cp as any).data_source === "loxone";
  const isPublicUsage = usageTypeOf(cp as any) === "public";
  const tabs = visibleChargePointTabs((cp as any).data_source, (cp as any).ocpp_link);
  const showTab = (tab: string) => tabs.includes(tab as any);

  // Warnings
  const warnings: { message: string; detail: string; time: string }[] = [];
  if (isLoxone) {
    if (loxoneLive?.status === "offline") {
      const at = loxoneLive.updatedAt ? new Date(loxoneLive.updatedAt) : null;
      warnings.push({
        message: t((loxoneLive.offlineReason === "heartbeat" ? "cpd.warnHeartbeat" : "cpd.warnStale") as any),
        detail: at ? `${t("cpd.lastMiniserver" as any)}: ${format(at, "dd.MM.yyyy HH:mm")}` : t("cpd.noMiniserver" as any),
        time: at ? format(at, "dd.MM.yyyy") : "—",
      });
    }
  } else if (cp.status === "offline") {
    warnings.push({
      message: "Verbindung zur Ladestation getrennt",
      detail: cp.last_heartbeat ? `Letzte OCPP-Nachricht: ${format(new Date(cp.last_heartbeat), "dd.MM.yyyy HH:mm")}` : "Keine OCPP-Nachricht empfangen",
      time: cp.last_heartbeat ? format(new Date(cp.last_heartbeat), "dd.MM.yyyy") : "—",
    });
  }
  if (!isLoxone && cp.status === "faulted") {
    warnings.push({
      message: "Störung an der Ladestation",
      detail: "Bitte Ladestation vor Ort prüfen",
      time: "Aktuell",
    });
  }

  const startEdit = () => {
    setForm({
      name: cp.name,
      address: cp.address || "",
      connector_count: String(cp.connector_count),
      max_power_kw: String(cp.max_power_kw),
      vendor: cp.vendor || "",
      model: cp.model || "",
      connector_type: cp.connector_type || "Type2",
      rfid_read_mode: (cp as any).rfid_read_mode || "raw",
      location_id: cp.location_id ?? "__none__",
    });
    setCoords({ lat: cp.latitude, lng: cp.longitude });
    setPhotoUrl(cp.photo_storage_path || cp.photo_url || null);
    setEditing(true);
  };

  const saveEdit = () => {
    updateChargePoint.mutate({
      id: cp.id,
      name: form.name,
      address: form.address || null,
      latitude: coords.lat,
      longitude: coords.lng,
      connector_count: parseInt(form.connector_count) || 1,
      max_power_kw: Math.max(0.1, parseFloat(form.max_power_kw) || 22),
      vendor: form.vendor || null,
      model: form.model || null,
      connector_type: form.connector_type || "Type2",
      rfid_read_mode: form.rfid_read_mode || "raw",
      location_id: form.location_id && form.location_id !== "__none__" ? form.location_id : null,
      photo_url: photoUrl,
    } as any);
    setEditing(false);
  };

  const geocodeAddress = async () => {
    if (!form.address.trim()) return;
    setGeocoding(true);
    try {
      const query = encodeURIComponent(form.address);
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${query}&limit=1`, { headers: { "Accept-Language": "de", "User-Agent": "SmartEnergyHub/1.0" } });
      const data = await res.json();
      if (data.length > 0) {
        setCoords({ lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) });
        toast({ title: "Koordinaten ermittelt", description: `${parseFloat(data[0].lat).toFixed(5)}, ${parseFloat(data[0].lon).toFixed(5)}` });
      } else {
        toast({ title: "Adresse nicht gefunden", variant: "destructive" });
      }
    } catch { toast({ title: "Geocoding-Fehler", variant: "destructive" }); }
    finally { setGeocoding(false); }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
      const path = `charge-points/${cp.id}/${crypto.randomUUID()}.${ext}`;

      const { error } = await supabase.storage
        .from("meter-photos")
        .upload(path, file, { contentType: file.type || undefined });
      if (error) throw error;

      setPhotoUrl(path);
      const previewUrl = await downloadSecureStorageObject("meter-photos", path);
      setPhotoPreviewUrl(previewUrl);
      updateChargePoint.mutate({ id: cp.id, photo_url: path } as any);
      toast({ title: "Foto hochgeladen", description: "Das Foto wurde gespeichert." });
    } catch (err: any) {
      console.error("Charge point photo upload failed:", err);
      toast({ title: "Upload fehlgeschlagen", description: err?.message ?? "Unbekannter Fehler", variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  // Energy settings (Lastmanagement, PV-Überschuss-Switch, Günstig-Laden) on charge point
  const dbEnergy = (cp as any)?.energy_settings as CpEnergyShape | undefined;
  const cpEnergy: CpEnergyShape | undefined = energyOverlay ?? dbEnergy;

  const saveEnergySettings = async (patch: Partial<CpEnergyShape>) => {
    if (!cp) return;
    const base = cpEnergy ?? {};
    const next: CpEnergyShape = { ...base, ...patch };
    // 1) Optimistic UI
    setEnergyOverlay(next);
    // 2) Patch React Query cache so other consumers also see the change immediately
    queryClient.setQueryData<any[]>(["charge-points"], (old) =>
      old ? old.map((row) => (row.id === cp.id ? { ...row, energy_settings: next } : row)) : old
    );
    // 3) Persist
    const { error } = await supabase
      .from("charge_points")
      .update({ energy_settings: next as any })
      .eq("id", cp.id);
    if (error) {
      // Roll back overlay on error
      setEnergyOverlay(null);
      queryClient.invalidateQueries({ queryKey: ["charge-points"] });
      toast({ title: "Fehler", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Energieeinstellungen gespeichert" });
    }
  };


  const saveAccessSettings = async (next: AccessSettings) => {
    if (!cp) return;
    const { error } = await supabase
      .from("charge_points")
      .update({ access_settings: next as any })
      .eq("id", cp.id);
    if (error) {
      toast({ title: "Fehler", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Zugangseinstellungen gespeichert" });
    }
  };


  const callOcppCommand = async (endpoint: string, body: Record<string, unknown>) => {
    const { data: { session: authSession } } = await supabase.auth.getSession();
    const token = authSession?.access_token;
    const res = await fetch(
      `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/ocpp-central/command/${endpoint}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify(body),
      }
    );
    return res.json();
  };

  const remoteAction = async (action: string, opts?: { resetType?: "Soft" | "Hard" }) => {
    if (!cp) return;
    setRemoteLoading(action);
    try {
      let result: any;
      switch (action) {
        case "Ladestation neu starten":
          result = await callOcppCommand("Reset", { chargePointId: cp.ocpp_id, type: opts?.resetType ?? "Soft" });
          break;
        case "Ladevorgang starten":
          result = await callOcppCommand("RemoteStartTransaction", { chargePointId: cp.ocpp_id, idTag: "APPBACKEND00", connectorId: selectedConnectorId });
          break;
        case "Ladevorgang stoppen": {
          const activeSession = sessions.find((s) => s.status === "active" && s.transaction_id);
          if (!activeSession?.transaction_id) {
            toast({ title: "Fehler", description: "Kein aktiver Ladevorgang gefunden", variant: "destructive" });
            return;
          }
          result = await callOcppCommand("RemoteStopTransaction", { transactionId: activeSession.transaction_id });
          break;
        }
        case "Status abfragen":
          result = await callOcppCommand("TriggerStatus", { chargePointId: cp.ocpp_id });
          break;
        case "Kabel entriegeln":
          result = await callOcppCommand("UnlockConnector", { chargePointId: cp.ocpp_id, connectorId: selectedConnectorId });
          break;
        case "Auf inaktiv setzen":
          result = await callOcppCommand("ChangeAvailability", { chargePointId: cp.ocpp_id, connectorId: 0, type: "Inoperative" });
          break;
        case "Messgrößen prüfen":
          result = await callOcppCommand("GetConfiguration", { chargePointId: cp.ocpp_id });
          break;
        case "Live-Daten aktivieren":
          result = await callOcppCommand("ChangeConfiguration", {
            chargePointId: cp.ocpp_id,
            key: "MeterValuesSampledData",
            value: "Energy.Active.Import.Register,Power.Active.Import,Voltage,Current.Import",
          });
          // zusätzlich Intervall auf 30s setzen (best-effort, kein Hard-Fail)
          await callOcppCommand("ChangeConfiguration", {
            chargePointId: cp.ocpp_id,
            key: "MeterValueSampleInterval",
            value: "30",
          }).catch(() => undefined);
          break;
        default:
          toast({ title: "Nicht unterstützt", description: action, variant: "destructive" });
          return;
      }
      if (result?.status === "Accepted") {
        toast({ title: "Fernbefehl gesendet", description: `${action} wird ausgeführt…` });
      } else {
        const friendly = mapOcppRejectMessage(action, result?.message, result?.errorCode);
        toast({ title: "Befehl abgelehnt", description: friendly, variant: "destructive" });
      }
    } catch (e: any) {
      toast({ title: "Fehler", description: e.message, variant: "destructive" });
    } finally {
      setRemoteLoading(null);
    }
  };

  const handleDelete = () => {
    deleteChargePoint.mutate(cp.id);
    navigate("/charging/points");
  };

// ---- FaultStatus sub-component (display only) ----
interface FaultStatusProps {
  cp: ChargePoint;
}

const FaultStatus = ({ cp }: FaultStatusProps) => {
  const isFaulted = cp.status === "faulted" || cp.status === "offline";

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3 p-4 border rounded-lg">
        <div className={`mt-0.5 rounded-full p-1.5 ${isFaulted ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          {isFaulted ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium">Automatische Störungsmeldung</p>
          <p className="text-sm text-muted-foreground">
            Bei Fehlerstatus oder Verbindungsabbruch wird automatisch eine Aufgabe in der Aufgabenverwaltung erstellt – direkt verknüpft mit diesem Ladepunkt.
          </p>
          {isFaulted && cp.last_heartbeat && (
            <p className="text-sm text-muted-foreground mt-1">
              Letzter Kontakt: {format(new Date(cp.last_heartbeat), "dd.MM.yyyy HH:mm", { locale: de })}
            </p>
          )}
        </div>
        <div className={`shrink-0 text-xs font-medium px-2 py-1 rounded-full ${isFaulted ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
          {isFaulted ? "Aktiv" : "OK"}
        </div>
      </div>
      {isFaulted && (
        <div className="flex items-start gap-2 rounded-md bg-destructive/10 border border-destructive/20 px-3 py-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Störungsaufgabe wurde automatisch angelegt. Status:{" "}
            <strong>{cp.status === "faulted" ? "Gestört (Faulted)" : "Offline"}</strong>.
          </span>
        </div>
      )}
    </div>
  );
};

// ---- Main Page ----

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background">
      <DashboardSidebar />
      <main className="flex-1 overflow-auto">
        <div className="p-4 md:p-8 space-y-6 max-w-7xl">
          {/* Header */}
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate("/charging/points")}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div className="flex-1">
              {cp.address && (
                <p className="text-sm text-muted-foreground">{cp.address}</p>
              )}
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-2xl font-bold text-foreground">{cp.name}</h1>
                <Badge variant={cfg.variant} className="gap-1">
                  <StatusIcon className="h-3 w-3" />
                  {t(cfg.labelKey as any)}
                </Badge>
                <UsageTypeBadge usageType={usageTypeOf(cp as any)} />
                {cpGroup && (
                  <Badge variant="outline" className="gap-1 text-xs cursor-pointer hover:bg-muted/50"
                    onClick={() => navigate("/charging/points")}>
                    <Users className="h-3 w-3" />
                    {cpGroup.name}
                  </Badge>
                )}
              </div>
              {!isLoxone && (
              <div className="flex items-center gap-1 flex-wrap">
                <ChargePointQrCode ocppId={cp.ocpp_id} name={cp.name} address={cp.address} variant="button" />
                {connectors.length > 1 && connectors.map((c) => (
                  <ChargePointQrCode
                    key={c.connector_id}
                    ocppId={cp.ocpp_id}
                    name={cp.name}
                    address={cp.address}
                    connectorId={c.connector_id}
                    connectorName={c.name || undefined}
                    variant="button"
                  />
                ))}
              </div>
              )}
            </div>
          </div>

          {/* Tabs */}
          <Tabs defaultValue="overview">
            <TabsList>
             <TabsTrigger value="overview">{t("cpd.tabOverview" as any)}</TabsTrigger>
              <TabsTrigger value="sessions">{t("cpd.tabSessions" as any)}</TabsTrigger>
              {showTab("ocpp-log") && <TabsTrigger value="ocpp-log">{t("cpd.tabOcppLog" as any)}</TabsTrigger>}
              <TabsTrigger value="details">{t("cpd.tabDetails" as any)}</TabsTrigger>
              <TabsTrigger value="energy">{t("cpd.tabEnergy" as any)}</TabsTrigger>
              {showTab("access") && <TabsTrigger value="access">{t("cpd.tabAccess" as any)}</TabsTrigger>}
              <TabsTrigger value="utilization" className="gap-1.5"><BarChart3 className="h-3.5 w-3.5" />Auslastung &amp; ROI</TabsTrigger>
              {showTab("maintenance") && <TabsTrigger value="maintenance" className="gap-1.5"><Wrench className="h-3.5 w-3.5" />Wartung</TabsTrigger>}
              {showTab("eichrecht") && <TabsTrigger value="eichrecht" className="gap-1.5"><ShieldCheck className="h-3.5 w-3.5" />Eichrecht</TabsTrigger>}
            </TabsList>


            <TabsContent value="overview" className="space-y-6 mt-6">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left column: stats + chart + warnings */}
                <div className="lg:col-span-2 space-y-6">
                  {loxoneLive && (
                    <Card>
                      <CardContent className="p-6"><LoxoneLiveValues live={loxoneLive} /></CardContent>
                    </Card>
                  )}
                  {!loxoneLive && (
                    <div className="border-b border-border pb-4">
                      <p className="text-sm text-muted-foreground">{t("cpLive.total" as any)}</p>
                      <p className="text-2xl font-semibold">{(() => {
                        const kw = cpOnline ? totalConnectorPower(ocppConnectorPower[cp.id] ?? {}, connectors.map((c) => c.connector_id)) : null;
                        const estimated = Object.values(ocppConnectorPower[cp.id] ?? {}).some((v) => v.estimated);
                        return `${estimated ? "≈ " : ""}${kw === null ? "— kW" : fmtKw(kw)}`;
                      })()}</p>
                    </div>
                  )}
                  {/* Stability score */}
                  <Card>
                    <CardContent className="p-6 flex items-center gap-4">
                      <div className={`h-10 w-10 rounded-full flex items-center justify-center ${uptimePercent == null ? "bg-muted text-muted-foreground" : uptimePercent > 80 ? "bg-primary/10 text-primary" : "bg-destructive/10 text-destructive"}`}>
                        <CheckCircle className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm text-muted-foreground">{t("cpd.stabilityScore" as any)}</p>
                        <p className="text-2xl font-bold">{uptimePercent == null ? "—" : `${fmtNum(uptimePercent, 2)} %`}</p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {uptimePercent == null
                            ? (isLoxone ? t("cpd.statsStartLoxone" as any) : "Noch keine Verbindungsdaten – Statistik startet, sobald die Wallbox erstmals verbunden war.")
                            : "Online-Anteil der letzten 30 Tage (5-Minuten-Snapshots)"}
                        </p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Statistics */}
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between pb-2">
                      <CardTitle className="flex items-center gap-2">
                        <BarChart3 className="h-4 w-4" />
                        {t("cpd.statistics" as any)}
                      </CardTitle>
                      <Select value={statsPeriod} onValueChange={setStatsPeriod}>
                        <SelectTrigger className="w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="7">{t("cpd.lastWeek" as any)}</SelectItem>
                          <SelectItem value="30">{t("cpd.lastMonth" as any)}</SelectItem>
                          <SelectItem value="90">{t("cpd.lastQuarter" as any)}</SelectItem>
                        </SelectContent>
                      </Select>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      {/* KPI row */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div className="border rounded-lg p-3">
                          <p className="text-xs text-muted-foreground">{t("cpd.totalKwhMeter" as any)}</p>
                          <p className="text-xl font-bold">
                            {ocppMeter.value != null ? fmtNum(ocppMeter.value) : fmtNum(totalKwh)}
                          </p>
                          {ocppMeter.timestamp && (
                            <p className="text-[10px] text-muted-foreground mt-0.5">
                              Stand: {format(new Date(ocppMeter.timestamp), "dd.MM. HH:mm")}
                            </p>
                          )}
                        </div>
                        <div className="border rounded-lg p-3">
                          <p className="text-xs text-muted-foreground">{t("cpd.sessions" as any)}</p>
                          <p className="text-xl font-bold">{sessionCount}</p>
                        </div>
                        <div className="border rounded-lg p-3">
                          <p className="text-xs text-muted-foreground">{t("cpd.successfulSessions" as any)}</p>
                          <p className="text-xl font-bold">{fmtNum(successRate, 0)} %</p>
                        </div>
                        <div className="border rounded-lg p-3">
                          <p className="text-xs text-muted-foreground">{t("cpd.uptime" as any)}</p>
                          <p className="text-xl font-bold">{uptimePercent == null ? "—" : `${fmtNum(uptimePercent, 2)} %`}</p>
                        </div>
                      </div>

                      {/* Stacked bar chart */}
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData} barCategoryGap="20%">
                            <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                            <YAxis hide />
                            <Tooltip
                              formatter={(value: number, name: string) => {
                                const label =
                                  name === "available" ? t("cpd.available" as any)
                                  : name === "charging" ? t("cpd.occupied" as any)
                                  : name === "error" ? "Offline"
                                  : "Keine Daten";
                                return [`${value.toFixed(1)} %`, label];
                              }}
                            />
                            <Legend
                              formatter={(value: string) =>
                                value === "available" ? t("cpd.available" as any)
                                : value === "charging" ? t("cpd.occupied" as any)
                                : value === "error" ? "Offline"
                                : "Keine Daten"
                              }
                            />
                            <Bar dataKey="available" stackId="a" fill="hsl(152, 55%, 42%)" radius={[0, 0, 0, 0]} />
                            <Bar dataKey="charging" stackId="a" fill="hsl(210, 90%, 55%)" radius={[0, 0, 0, 0]} />
                            <Bar dataKey="error" stackId="a" fill="hsl(30, 95%, 55%)" radius={[0, 0, 0, 0]} />
                            <Bar dataKey="noData" stackId="a" fill="hsl(var(--muted))" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Warnings */}
                  {warnings.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">{warnings.length} {warnings.length > 1 ? t("cpd.warningsPlural" as any) : t("cpd.warnings" as any)}</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {warnings.map((w, i) => (
                          <div key={i} className="flex items-start gap-3 p-3 bg-destructive/5 rounded-lg">
                            <AlertTriangle className="h-5 w-5 text-destructive mt-0.5 shrink-0" />
                            <div className="flex-1">
                              <p className="font-medium text-sm">{w.message}</p>
                              <p className="text-xs text-muted-foreground">{w.detail}</p>
                            </div>
                            <span className="text-xs text-muted-foreground whitespace-nowrap">{w.time}</span>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  {/* Standortkarte – read-only Anzeige (Bearbeiten erfolgt im Bearbeiten-Dialog) */}
                  <Card>
                    <CardHeader className="pb-2 flex flex-row items-center justify-between">
                      <CardTitle className="text-base flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-primary" />
                        Standort auf Karte
                      </CardTitle>
                      {cp.latitude && cp.longitude && (
                        <span className="text-xs font-mono text-muted-foreground hidden sm:inline">
                          {cp.latitude.toFixed(5)}, {cp.longitude.toFixed(5)}
                        </span>
                      )}
                    </CardHeader>
                    <CardContent>
                      <SingleChargePointMap
                        latitude={cp.latitude}
                        longitude={cp.longitude}
                        onPositionChange={() => {}}
                        readOnly
                      />
                    </CardContent>
                  </Card>
                </div>


                {/* Right sidebar */}
                <div className="space-y-6">
                  {/* Connector Status */}
                  {connectors.length > 0 && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base flex items-center gap-2">
                          <PlugZap className="h-4 w-4" />
                          Anschlüsse
                          {bothConnections && (
                            <span className="text-xs font-normal text-muted-foreground" data-testid="connector-state-source">· {t((stateSource === "ocpp" ? "stConn.stateFromOcpp" : "stConn.stateFromModbus") as any)}</span>
                          )}
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <ConnectorStatusGrid
                          connectors={stateLive ? connectors.map((c) => ({ ...c, status: !stateLive.online ? stateLive.status : stateLive.connectors?.[c.connector_id]?.status ?? (connectors.length === 1 ? stateLive.status : "unknown") })) : connectors}
                          viaLoxone={isLoxone && stateSource === "modbus"}
                          livePower={loxoneLive ? (loxoneLive.connectors ?? (connectors.length === 1 ? { [connectors[0].connector_id]: { powerKw: loxoneLive.powerKw } } : {})) : ocppConnectorPower[cp.id]}
                          selectedConnectorId={selectedConnectorId}
                          onSelectConnector={setSelectedConnectorId}
                          selectable={isAdmin}
                          wsConnected={cpOnline}
                          lastHeartbeat={cp?.last_heartbeat ?? null}
                          lastWsPongAt={(cp as any)?.last_ws_pong_at ?? null}
                          editable={isAdmin}
                          onReorder={isAdmin ? reorderConnectors : undefined}
                        />
                        {isAdmin && !isLoxone && connectors.length > 1 && (
                          <p className="text-[10px] text-muted-foreground mt-2">
                            {(() => { const sc = connectors.find(c => c.connector_id === selectedConnectorId); return sc?.name || `Anschluss ${selectedConnectorId}`; })()} ausgewählt für Fernbefehle
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  )}

                  {/* Remote actions (nur OCPP) */}
                  {isAdmin && !isLoxone && (
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Settings className="h-4 w-4" />
                            {t("cpd.remoteFunctions" as any)}
                          </CardTitle>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => remoteAction("Wartung einstellen")}>
                                <Wrench className="h-4 w-4 mr-2" /> {t("cpd.maintenance" as any)}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-1">
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => setResetDialogOpen(true)}>
                          <RefreshCw className="h-4 w-4" /> {t("cpd.restart" as any)}
                        </Button>
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Ladevorgang starten")}>
                          <Play className="h-4 w-4" /> {t("cpd.startCharging" as any)}
                        </Button>
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Ladevorgang stoppen")}>
                          <Square className="h-4 w-4" /> {t("cpd.stopCharging" as any)}
                        </Button>
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Status abfragen")}>
                          <RefreshCw className="h-4 w-4" /> Status abfragen
                        </Button>
                        {canUnlockConnector(cp as any) && (
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Kabel entriegeln")}>
                          <Unlock className="h-4 w-4" /> {t("cpd.unlockCable" as any)}
                        </Button>
                        )}
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Auf inaktiv setzen")}>
                          <Power className="h-4 w-4" /> {t("cpd.setInactive" as any)}
                        </Button>
                        <Separator className="my-1" />
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Messgrößen prüfen")} disabled={remoteLoading === "Messgrößen prüfen"}>
                          <Radio className="h-4 w-4" /> Messgrößen prüfen
                        </Button>
                        <Button variant="ghost" className="w-full justify-start gap-2 text-sm" onClick={() => remoteAction("Live-Daten aktivieren")} disabled={remoteLoading === "Live-Daten aktivieren"}>
                          <Activity className="h-4 w-4" /> Live-Daten aktivieren
                        </Button>
                      </CardContent>
                    </Card>
                  )}

                  <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Ladestation neu starten</AlertDialogTitle>
                        <AlertDialogDescription asChild>
                          <div className="space-y-3 text-sm">
                            <p><strong>Soft Reset</strong> (empfohlen): Die Ladestation beendet laufende Ladevorgänge sauber und startet nur die Software neu. Dauert ca. 10–30 s.</p>
                            <p><strong>Hard Reset</strong>: Power-Cycle der gesamten Hardware. Laufende Ladevorgänge werden <strong>abrupt abgebrochen</strong>. Nur verwenden, wenn die Box nicht mehr reagiert.</p>
                          </div>
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter className="flex-col sm:flex-row gap-2">
                        <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => { setResetDialogOpen(false); remoteAction("Ladestation neu starten", { resetType: "Hard" }); }}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Hard Reset
                        </AlertDialogAction>
                        <AlertDialogAction
                          onClick={() => { setResetDialogOpen(false); remoteAction("Ladestation neu starten", { resetType: "Soft" }); }}
                        >
                          Soft Reset (empfohlen)
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  {/* Photo */}
                  <Card>
                    <CardContent className="p-0">
                      <div className="relative w-full aspect-video bg-muted rounded-t-lg overflow-hidden flex items-center justify-center">
                        {currentPhotoUrl ? (
                          <img src={currentPhotoUrl} alt={cp.name} className="object-cover w-full h-full" />
                        ) : (
                          <div className="text-muted-foreground flex flex-col items-center gap-2">
                            <Camera className="h-8 w-8" />
                            <span className="text-xs">Kein Foto</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>

                  {/* Info card */}
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">Details</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Marke und Modell:</span>
                          <span className="font-medium text-right">{[cp.vendor, cp.model].filter(Boolean).join(" · ") || "—"}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Anschlüsse:</span>
                          <span className="font-medium">{cp.connector_count}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Max. kW:</span>
                          <span className="font-medium">{fmtKw(cp.max_power_kw)}</span>
                        </div>
                        <Separator />
                        {!isLoxone && (
                          <>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">OCPP-ID:</span>
                              <span className="font-mono font-medium">{cp.ocpp_id}</span>
                            </div>
                            <Separator />
                          </>
                        )}
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Firmware:</span>
                          <span className="font-medium">{cp.firmware_version || "—"}</span>
                        </div>
                        <Separator />
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Standort:</span>
                          <span className="font-medium text-right">{cp.address || "—"}</span>
                        </div>
                        {cp.latitude && cp.longitude && (
                          <>
                            <Separator />
                            <div className="flex justify-between items-center">
                              <span className="text-muted-foreground">Koordinaten:</span>
                              <span className="text-xs font-mono flex items-center gap-1">
                                <MapPin className="h-3 w-3" />
                                {cp.latitude.toFixed(5)}, {cp.longitude.toFixed(5)}
                              </span>
                            </div>
                          </>
                        )}
                        <Separator />
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">{isLoxone ? `${t("cpd.lastMiniserver" as any)}:` : "Letzte OCPP-Nachricht:"}</span>
                          <span className="font-medium">{isLoxone
                            ? (loxoneLive?.updatedAt ? format(new Date(loxoneLive.updatedAt), "dd.MM.yy HH:mm") : "—")
                            : cp.last_heartbeat ? format(new Date(cp.last_heartbeat), "dd.MM.yy HH:mm") : "—"}</span>
                        </div>
                        {!isLoxone && (cp as any).last_ws_pong_at && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Letzter Verbindungs-Ping:</span>
                            <span className="font-medium">{format(new Date((cp as any).last_ws_pong_at), "dd.MM.yy HH:mm:ss")}</span>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </div>
            </TabsContent>

            {/* Sessions tab */}
            <TabsContent value="sessions" className="mt-6">
              <Card>
                <CardHeader>
                  <CardTitle>Ladevorgänge</CardTitle>
                </CardHeader>
                <CardContent>
                  {(sessionsFromModbus(cp as any) || sessions.some((x) => x.source === "modbus")) && (
                    <p className="text-xs text-muted-foreground mb-3" data-testid="modbus-sessions-note">{t("modbusSessions.note" as any)}</p>
                  )}
                  {sessions.length === 0 ? (
                    <p className="text-muted-foreground text-sm">Keine Ladevorgänge vorhanden.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>{t("cpd.sessionConnector" as any)}</TableHead>
                          <TableHead>Start</TableHead>
                          <TableHead>Ende</TableHead>
                          <TableHead>Dauer</TableHead>
                          <TableHead>Energie</TableHead>
                          <TableHead>RFID</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Grund</TableHead>
                          <TableHead>Beleg</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {sessions.map((s) => {
                          const start = new Date(s.start_time);
                          const end = s.stop_time ? new Date(s.stop_time) : null;
                          const durationMs = end ? end.getTime() - start.getTime() : Date.now() - start.getTime();
                          const durationMin = Math.round(durationMs / 60000);
                          const hours = Math.floor(durationMin / 60);
                          const mins = durationMin % 60;
                          const durationStr = hours > 0 ? `${hours} h ${mins} min` : `${mins} min`;

                          const statusLabel = s.status === "active" ? "Lädt" : "Beendet";
                          const statusVariant = s.status === "active" ? "secondary" as const : "outline" as const;

                          const reasonMap: Record<string, string> = {
                            Local: "Lokal",
                            Remote: "Fernsteuerung",
                            EVDisconnected: "Kabel getrennt",
                            ConnectionLost: "Verbindung ausgefallen",
                            PowerLoss: "Stromausfall",
                            Reboot: "Neustart",
                            HardReset: "Hard-Reset",
                            SoftReset: "Soft-Reset",
                            Other: "Sonstiges",
                          };

                          return (
                            <TableRow key={s.id}>
                              <TableCell className="text-sm whitespace-nowrap">{connectors.find((c) => c.connector_id === s.connector_id)?.name || `${t("ocppTab.connector" as any)} ${s.connector_id}`}</TableCell>
                              <TableCell className="text-sm">{format(start, "dd.MM.yyyy HH:mm")}</TableCell>
                              <TableCell className="text-sm">{end ? format(end, "dd.MM.yyyy HH:mm") : "—"}</TableCell>
                              <TableCell className="text-sm">{durationStr}</TableCell>
                              <TableCell>
                                {s.invalid_reason ? (
                                  <span data-testid="modbus-session-invalid">
                                    <Badge variant="destructive">{t("modbusSessions.invalid" as any)}</Badge>
                                    <span className="block text-[10px] text-muted-foreground">{t("modbusSessions.invalidHint" as any)}</span>
                                  </span>
                                ) : (
                                  <>
                                    {fmtKwh(s.energy_kwh)}
                                    {s.source === "modbus" && (
                                      <span className="block text-[10px] text-muted-foreground">
                                        {t((s.energy_source === "power_integral" ? "modbusSessions.fromPower" : "modbusSessions.fromModbus") as any)}
                                        {s.peak_power_kw != null && ` · ${t("modbusSessions.peak" as any)} ${fmtKw(s.peak_power_kw)}`}
                                        {s.modbus_state?.incomplete && ` · ${t("modbusSessions.incomplete" as any)}`}
                                        {s.modbus_state?.implausible && ` · ${t("modbusSessions.implausible" as any)}`}
                                      </span>
                                    )}
                                  </>
                                )}
                              </TableCell>
                              <TableCell className="text-sm">{resolveTag(s.id_tag) ? <span>{resolveTag(s.id_tag)} <span className="text-muted-foreground font-mono text-xs">({s.id_tag})</span></span> : s.id_tag || "—"}</TableCell>
                              <TableCell>
                                <Badge variant={statusVariant}>{statusLabel}</Badge>
                              </TableCell>
                              <TableCell className="text-sm text-muted-foreground">
                                {s.stop_reason ? (reasonMap[s.stop_reason] || s.stop_reason) : "—"}
                              </TableCell>
                              <TableCell>
                                {s.source === "modbus" ? <span className="text-muted-foreground">—</span> : (
                                <Button variant="ghost" size="sm" onClick={() => setOcmfSessionId(s.id)}>
                                  <ShieldCheck className="mr-1 h-3.5 w-3.5" /> OCMF
                                </Button>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* OCPP Log tab */}
            {showTab("ocpp-log") && (
            <TabsContent value="ocpp-log" className="mt-6">
              <OcppTab
                chargePoint={cp as any}
                connectors={connectors}
                isAdmin={!!isAdmin}
                onRequestConfiguration={() => callOcppCommand("GetConfiguration", { chargePointId: cp.ocpp_id })}
                compare={bothConnections ? { ocppOnline, ocppPower: ocppConnectorPower[cp.id], modbus: loxoneLive?.connectors } : undefined}
              />
            </TabsContent>
            )}

            {/* Details tab */}
            <TabsContent value="details" className="mt-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle>Ladepunkt-Details</CardTitle>
                  {isAdmin && !editing && (
                    <Button variant="outline" onClick={startEdit}>Bearbeiten</Button>
                  )}
                </CardHeader>
                <CardContent>
                  {!editing && (
                    <div className="mb-6 max-w-xl border rounded-lg p-4">
                      <UsageTypeSetting chargePointId={cp.id} usageType={usageTypeOf(cp as any)} isAdmin={isAdmin} />
                      {stationTemplateOf(cp as any) && stationTemplateOf(cp as any)!.connections.length > 1 && !(cp as any).controlled_by_charge_point_id && (
                        <div className="mt-4 pt-4 border-t"><StationConnectionSetting chargePoint={cp as any} isAdmin={isAdmin} /></div>
                      )}
                      <div className="mt-4 pt-4 border-t"><StationTemplateSetting chargePoint={cp as any} /></div>
                    </div>
                  )}
                  {editing ? (
                    <div className="space-y-4 max-w-xl">
                      <div className="grid grid-cols-2 gap-4">
                        <div><Label>Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
                      </div>
                      {showTab("ocpp-log") && (
                        <p className="text-xs text-muted-foreground" data-testid="ocpp-settings-moved">{t("ocppTab.movedNote" as any)}</p>
                      )}
                      <div>
                        <Label>Liegenschaft <span className="text-xs text-muted-foreground font-normal">— optional, direkte Zuordnung</span></Label>
                        <Select value={form.location_id} onValueChange={(v) => setForm({ ...form, location_id: v })}>
                          <SelectTrigger><SelectValue placeholder="Keine / via Gruppe" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="__none__">Keine / via Gruppe</SelectItem>
                            {locations.map((loc) => (
                              <SelectItem key={loc.id} value={loc.id}>{loc.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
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
                        <div className="mt-3">
                          <SingleChargePointMap
                            latitude={coords.lat}
                            longitude={coords.lng}
                            alwaysEditable
                            currentName={form.name}
                            otherPoints={chargePoints
                              .filter((c) => c.id !== id && c.latitude != null && c.longitude != null)
                              .map((c) => ({
                                id: c.id,
                                name: c.name,
                                latitude: c.latitude as number,
                                longitude: c.longitude as number,
                              }))}
                            onPositionChange={(lat, lng) => setCoords({ lat, lng })}
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            Marker per Drag &amp; Drop verschieben. Änderungen werden mit „Speichern" übernommen.
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div><Label>Anschlüsse</Label><Input type="number" min="1" value={form.connector_count} onChange={(e) => setForm({ ...form, connector_count: e.target.value })} /></div>
                        <div><Label>Max. Leistung (kW)</Label><Input type="number" min="0.1" step="0.1" value={form.max_power_kw} onChange={(e) => { const v = e.target.value; if (v === "" || parseFloat(v) >= 0) setForm({ ...form, max_power_kw: v }); }} /></div>
                      </div>
                      <div>
                        <Label>Steckertypen</Label>
                        <div className="flex flex-wrap gap-3 mt-2">
                          {CONNECTOR_OPTIONS.map((opt) => {
                            const selected = form.connector_type.split(",").includes(opt.value);
                            return (
                              <label key={opt.value} className="flex items-center gap-2 cursor-pointer">
                                <Checkbox checked={selected} onCheckedChange={() => toggleConnectorType(opt.value)} />
                                <span className="text-sm">{opt.label}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <Label>Hersteller</Label>
                          {knownVendors.length > 0 ? (
                            <Select value={form.vendor} onValueChange={(v) => setForm({ ...form, vendor: v, model: "" })}>
                              <SelectTrigger><SelectValue placeholder="Hersteller wählen" /></SelectTrigger>
                              <SelectContent>
                                {/* Include current vendor if not in known list */}
                                {form.vendor && !knownVendors.includes(form.vendor) && (
                                  <SelectItem value={form.vendor}>{form.vendor}</SelectItem>
                                )}
                                {knownVendors.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                              </SelectContent>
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
                      <div className={isLoxone ? "hidden" : undefined}>
                        <Label>RFID-Lesemodus</Label>
                        <Select value={form.rfid_read_mode} onValueChange={(v) => setForm({ ...form, rfid_read_mode: v })}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="raw">Original (z.B. 432503FC → 432503FC)</SelectItem>
                            <SelectItem value="nibble_swap">Hex-Stellen je Byte tauschen (z.B. 432503FC → 345230CF)</SelectItem>
                            <SelectItem value="byte_reversed">Byte-Reihenfolge umdrehen (z.B. 432503FC → FC032543)</SelectItem>
                            <SelectItem value="byte_reversed_nibble_swap">Beides kombiniert (z.B. 432503FC → CF305234)</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground mt-1">
                          Wie diese Wallbox RFID-Tags ausliest. Beispiel zeigt, wie der Roh-Tag <code>432503FC</code> in den hinterlegten Tag umgerechnet wird. Falsche Auswahl führt zu „Tag unbekannt" – im Zweifel verschiedene Modi testen.
                          <br />
                          <span className="opacity-70">Hinweis: Manche Hersteller (z.B. Wallbe) bezeichnen das Tauschen der Hex-Stellen je Byte selbst als „BYTE_REVERSED". Maßgeblich ist hier das Beispiel.</span>
                        </p>
                      </div>
                      </div>
                      {/* Photo upload */}
                      <div>
                        <Label>Foto</Label>
                        <div className="flex items-center gap-3 mt-1">
                          {currentPhotoUrl && <img src={currentPhotoUrl} alt="Vorschau" className="h-16 w-16 rounded object-cover" />}
                          <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading}>
                            {uploading ? "Lädt…" : "Foto hochladen"}
                          </Button>
                          {photoUrl && <Button variant="ghost" size="sm" onClick={() => setPhotoUrl(null)}><Trash2 className="h-4 w-4" /></Button>}
                          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
                        </div>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button variant="outline" onClick={() => setEditing(false)}><X className="h-4 w-4 mr-1" />Abbrechen</Button>
                        <Button onClick={saveEdit} disabled={!form.name}><Save className="h-4 w-4 mr-1" />Speichern</Button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm max-w-xl">
                      <div><span className="text-muted-foreground">Name:</span></div><div className="font-medium">{cp.name}</div>
                      {!isLoxone && (<><div><span className="text-muted-foreground">OCPP-ID:</span></div><div className="font-mono font-medium">{cp.ocpp_id}</div></>)}
                      <div><span className="text-muted-foreground">Standort:</span></div><div className="font-medium">{cp.address || "—"}</div>
                      <div><span className="text-muted-foreground">Hersteller:</span></div><div className="font-medium">{cp.vendor || "—"}</div>
                      <div><span className="text-muted-foreground">Modell:</span></div><div className="font-medium">{cp.model || "—"}</div>
                      <div><span className="text-muted-foreground">Steckertypen:</span></div><div className="font-medium">{formatConnectorTypes(cp.connector_type)}</div>
                      <div><span className="text-muted-foreground">Anschlüsse:</span></div><div className="font-medium">{cp.connector_count}</div>
                      <div><span className="text-muted-foreground">Max. Leistung:</span></div><div className="font-medium">{fmtKw(cp.max_power_kw)}</div>
                      <div><span className="text-muted-foreground">Firmware:</span></div><div className="font-medium">{cp.firmware_version || "—"}</div>
                    </div>
                  )}
                  {!editing && !isLoxone && (
                    <div className="mt-6 pt-4 border-t">
                      <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                        <Activity className="h-4 w-4 text-primary" /> Live-Daten
                      </h3>
                      <div className="max-w-xl">
                        <LiveDataPanel live={liveData} />
                        {ocppCapabilities?.supported_measurands?.length ? (
                          <p className="text-xs text-muted-foreground mt-3">
                            Unterstützte Messgrößen: {ocppCapabilities.supported_measurands.join(", ")}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
              <ModbusInstancePanel chargePointId={cp.id} canEdit={!!isAdmin} />
            </TabsContent>


            {/* Energy Management tab */}
            <TabsContent value="energy" className="mt-6 space-y-6">
              {/* ELMI-Vorlage: Einrichtung als Abfolge mit einem Speichern; andere Stationen wie bisher. */}
              {energyView === "ocpp_limit" ? null : isElmiChargePoint(cp as any) && isAdmin ? (
                <StationEnergySetup chargePoint={cp as any} live={loxoneLive} canEdit />
              ) : usesStationEnergyManagement(cp as any) ? (
                <StationEnergySetup chargePoint={cp as any} live={loxoneLive} canEdit={false} />
              ) : (
                <LoxoneLiveSourceCard chargePoint={cp as any} live={loxoneLive} canEdit={!!isAdmin} />
              )}
              {energyView === "ocpp_limit" && (
                <>
                  <p className="rounded-md border p-3 text-sm text-muted-foreground" data-testid="elmi-ocpp-only-hint">{t("stTpl.ocppOnlyHint" as any)}</p>
                  <OcppStaticLimitCard chargePoint={cp as any} canEdit={!!isAdmin} />
                </>
              )}
              {energyView === "ocpp_cards" && <ElmiStorageControlCard chargePoint={cp as any} canEdit={!!isAdmin} />}
              {/* ELMI über Modbus: die OCPP-Energiekarten wirken dort nicht; es gilt die gemeinsame Karte der Station. */}
              {usesStationEnergyManagement(cp as any) ? null : cpGroup ? (
                <Card>
                  <CardContent className="py-8">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="h-6 w-6 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold text-base">Energiemanagement wird durch Gruppe gesteuert</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Dieser Ladepunkt gehört zur Gruppe <strong>„{cpGroup.name}"</strong>. Die Energiemanagement-Einstellungen werden zentral für alle Ladepunkte der Gruppe verwaltet.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 w-full max-w-md mt-2">
                        <div className="border rounded-lg p-3 text-left">
                          <p className="text-xs text-muted-foreground">Dynamisches Lastmanagement</p>
                          <p className="font-medium text-sm">{cpGroup.energy_settings.dynamic_load_management ? "Aktiv" : "Inaktiv"}</p>
                        </div>
                        <div className="border rounded-lg p-3 text-left">
                          <p className="text-xs text-muted-foreground">PV-Überschussladen</p>
                          <p className="font-medium text-sm">{cpGroup.energy_settings.pv_surplus_charging ? "Aktiv" : "Inaktiv"}</p>
                        </div>
                        {(() => {
                          const pls = (cpGroup.energy_settings as any).power_limit_schedule;
                          const isActive = pls?.enabled;
                          let label = "Keine";
                          let detail: string | null = null;
                          if (isActive) {
                            const limitStr = pls.limit_type === "minimal"
                              ? "Minimale Leistung"
                              : pls.limit_kw ? `${pls.limit_kw} kW` : "—";
                            const timeStr = pls.mode === "allday"
                              ? "Ganztägig"
                              : `${pls.time_from}–${pls.time_to} Uhr`;
                            label = limitStr;
                            detail = timeStr;
                          }
                          return (
                            <div className={`border rounded-lg p-3 text-left ${isActive ? "border-primary/30 bg-primary/5" : ""}`}>
                              <p className="text-xs text-muted-foreground">Leistungsbegrenzung (Gruppe)</p>
                              <p className={`font-medium text-sm ${isActive ? "text-primary" : ""}`}>{label}</p>
                              {detail && <p className="text-xs text-muted-foreground mt-0.5">{detail}</p>}
                            </div>
                          );
                        })()}
                        <div className="border rounded-lg p-3 text-left">
                          <p className="text-xs text-muted-foreground">Günstig-Laden-Modus</p>
                          <p className="font-medium text-sm">{cpGroup.energy_settings.cheap_charging_mode ? "Aktiv" : "Inaktiv"}</p>
                        </div>
                      </div>
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/charging/points")}>
                        <ExternalLink className="h-3.5 w-3.5" /> Zur Gruppenkonfiguration
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Gauge className="h-5 w-5" />
                        Leistungsbegrenzung
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      {powerLimit && (
                        <PowerLimitScheduler
                          value={powerLimit}
                          onChange={setPowerLimit}
                          onSave={handleSavePowerLimit}
                          isSaving={savingPowerLimit}
                          disabled={!isAdmin}
                          maxPowerKw={cp.max_power_kw}
                        />
                      )}
                    </CardContent>
                  </Card>

                  {/* ELMI nur mit OCPP: über OCPP 1.6 ist dort allein die Leistungsbegrenzung regelbar. */}
                  {energyView !== "ocpp_limit" && (<Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Weitere Energiefunktionen
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Dynamisches Lastmanagement (Soft-Limit) */}
                      <div className="p-4 border rounded-lg space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">Dynamisches Lastmanagement (Soft-Limit)</p>
                            <p className="text-sm text-muted-foreground">
                              Drosselt diesen Ladepunkt, sobald der Referenzzähler das Limit überschreitet.
                            </p>
                          </div>
                          <Switch
                            checked={cpEnergy?.dlm?.enabled ?? cpEnergy?.dynamic_load_management ?? false}
                            onCheckedChange={(v) => {
                              const prev = cpEnergy?.dlm ?? { enabled: false, limit_kw: null, reference_meter_id: null };
                              saveEnergySettings({
                                dynamic_load_management: v,
                                dlm: { ...prev, enabled: v },
                              });
                            }}
                            disabled={!isAdmin}
                          />
                        </div>
                        {(cpEnergy?.dlm?.enabled ?? cpEnergy?.dynamic_load_management) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t">
                            <div className="space-y-1.5">
                              <Label className="text-xs">Limit (kW)</Label>
                              <Input
                                type="number"
                                min={0}
                                step="0.1"
                                placeholder="z.B. 22"
                                value={cpEnergy?.dlm?.limit_kw ?? ""}
                                onChange={(e) => {
                                  const prev = cpEnergy?.dlm ?? { enabled: true, limit_kw: null, reference_meter_id: null };
                                  saveEnergySettings({
                                    dlm: { ...prev, limit_kw: e.target.value === "" ? null : Number(e.target.value) },
                                  });
                                }}
                                disabled={!isAdmin}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">Referenzzähler</Label>
                              <Select
                                value={cpEnergy?.dlm?.reference_meter_id ?? ""}
                                onValueChange={(v) => {
                                  const prev = cpEnergy?.dlm ?? { enabled: true, limit_kw: null, reference_meter_id: null };
                                  saveEnergySettings({
                                    dlm: { ...prev, reference_meter_id: v || null },
                                  });
                                }}
                                disabled={!isAdmin}
                              >
                                <SelectTrigger><SelectValue placeholder="Zähler wählen…" /></SelectTrigger>
                                <SelectContent>
                                  {meters.map((m: any) => (
                                    <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <p className="text-xs text-muted-foreground md:col-span-2 flex items-center gap-1">
                              <Info className="h-3 w-3" /> Der Referenzzähler misst die Last des Stromkreises, an dem der Ladepunkt hängt (z. B. Unterverteilung). Hardlimit am Hausanschluss wird zusätzlich am Standort konfiguriert.
                            </p>
                          </div>
                        )}
                      </div>

                      {/* PV-Überschussladen */}
                      <div className="border rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">PV-Überschussladen</p>
                            <p className="text-sm text-muted-foreground">
                              Laden priorisiert mit eigenem Solarstrom
                            </p>
                          </div>
                          <Switch
                            checked={cpEnergy?.pv_surplus_charging ?? false}
                            onCheckedChange={(v) => saveEnergySettings({ pv_surplus_charging: v })}
                            disabled={!isAdmin}
                          />
                        </div>
                        {cpEnergy?.pv_surplus_charging && (
                          <ChargePointSolarChargingConfig
                            chargePointId={cp.id}
                            locationId={cp.location_id}
                            isAdmin={isAdmin}
                            pvSurplusEnabled={true}
                          />
                        )}
                      </div>

                      {/* Lademodus je Anschluss */}
                      {availableChargingModes(cp as any).length > 0 && connectors.length > 0 && (
                        <div className="border rounded-lg p-4 space-y-3">
                          <div>
                            <p className="font-medium">{t("chargingMode.title" as any)}</p>
                            <p className="text-sm text-muted-foreground">{t("chargingMode.subtitle" as any)}</p>
                          </div>
                          <ChargingModePanel chargePoint={cp as any} connectors={connectors} isAdmin={isAdmin} slowSamples={slowSamples} />
                        </div>
                      )}

                      {/* Günstig-Laden */}
                      <div className="border rounded-lg p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">Günstig-Laden-Modus</p>
                            <p className="text-sm text-muted-foreground">
                              {isPublicUsage ? t("chargingMode.cheapLockedPublic" as any) : "Laden automatisch in Niedrigtarifzeiten verschieben"}
                            </p>
                          </div>
                          <Switch
                            disabled={!isAdmin || isPublicUsage}
                            checked={!isPublicUsage && (cpEnergy?.cheap_charging?.enabled ?? cpEnergy?.cheap_charging_mode ?? false)}
                            onCheckedChange={(v) => {
                              const prev = cpEnergy?.cheap_charging ?? {
                                max_price_eur_mwh: 60,
                                limit_kw: 11,
                                use_fallback_window: true,
                                fallback_time_from: "22:00",
                                fallback_time_to: "06:00",
                                enabled: false,
                              };
                              saveEnergySettings({
                                cheap_charging_mode: v,
                                cheap_charging: { ...prev, enabled: v },
                              });
                            }}
                          />
                        </div>

                        {!isPublicUsage && (cpEnergy?.cheap_charging?.enabled ?? cpEnergy?.cheap_charging_mode) && (
                          <div className="grid grid-cols-2 gap-3 pt-2 border-t">
                            <div className="space-y-1">
                              <Label className="text-xs">Max. Preis (€/MWh)</Label>
                              <Input
                                type="number"
                                value={cpEnergy?.cheap_charging?.max_price_eur_mwh ?? 60}
                                onChange={(e) => {
                                  const prev = cpEnergy?.cheap_charging ?? {
                                    enabled: true,
                                    limit_kw: 11,
                                    use_fallback_window: true,
                                    fallback_time_from: "22:00",
                                    fallback_time_to: "06:00",
                                    max_price_eur_mwh: 60,
                                  };
                                  saveEnergySettings({
                                    cheap_charging: { ...prev, max_price_eur_mwh: Number(e.target.value) },
                                  });
                                }}
                                className="h-8 text-sm"
                                disabled={!isAdmin}
                              />
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Lade-Limit (kW)</Label>
                              <Input
                                type="number"
                                value={cpEnergy?.cheap_charging?.limit_kw ?? 11}
                                onChange={(e) => {
                                  const prev = cpEnergy?.cheap_charging ?? {
                                    enabled: true,
                                    max_price_eur_mwh: 60,
                                    use_fallback_window: true,
                                    fallback_time_from: "22:00",
                                    fallback_time_to: "06:00",
                                    limit_kw: 11,
                                  };
                                  saveEnergySettings({
                                    cheap_charging: { ...prev, limit_kw: Number(e.target.value) },
                                  });
                                }}
                                className="h-8 text-sm"
                                disabled={!isAdmin}
                              />
                            </div>
                            <div className="col-span-2 flex items-center gap-2 pt-1">
                              <Switch
                                checked={cpEnergy?.cheap_charging?.use_fallback_window ?? true}
                                onCheckedChange={(v) => {
                                  const prev = cpEnergy?.cheap_charging ?? {
                                    enabled: true,
                                    max_price_eur_mwh: 60,
                                    limit_kw: 11,
                                    fallback_time_from: "22:00",
                                    fallback_time_to: "06:00",
                                    use_fallback_window: true,
                                  };
                                  saveEnergySettings({
                                    cheap_charging: { ...prev, use_fallback_window: v },
                                  });
                                }}
                                disabled={!isAdmin}
                              />
                              <Label className="text-xs">Fallback-Zeitfenster nutzen, wenn keine Spotpreise verfügbar</Label>
                            </div>
                            {(cpEnergy?.cheap_charging?.use_fallback_window ?? true) && (
                              <>
                                <div className="space-y-1">
                                  <Label className="text-xs">Von</Label>
                                  <Input
                                    type="time"
                                    value={cpEnergy?.cheap_charging?.fallback_time_from ?? "22:00"}
                                    onChange={(e) => {
                                      const prev = cpEnergy?.cheap_charging ?? {
                                        enabled: true,
                                        max_price_eur_mwh: 60,
                                        limit_kw: 11,
                                        use_fallback_window: true,
                                        fallback_time_to: "06:00",
                                        fallback_time_from: "22:00",
                                      };
                                      saveEnergySettings({
                                        cheap_charging: { ...prev, fallback_time_from: e.target.value },
                                      });
                                    }}
                                    className="h-8 text-sm"
                                    disabled={!isAdmin}
                                  />
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs">Bis</Label>
                                  <Input
                                    type="time"
                                    value={cpEnergy?.cheap_charging?.fallback_time_to ?? "06:00"}
                                    onChange={(e) => {
                                      const prev = cpEnergy?.cheap_charging ?? {
                                        enabled: true,
                                        max_price_eur_mwh: 60,
                                        limit_kw: 11,
                                        use_fallback_window: true,
                                        fallback_time_from: "22:00",
                                        fallback_time_to: "06:00",
                                      };
                                      saveEnergySettings({
                                        cheap_charging: { ...prev, fallback_time_to: e.target.value },
                                      });
                                    }}
                                    className="h-8 text-sm"
                                    disabled={!isAdmin}
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Info className="h-3 w-3" />
                        Diese Einstellungen gelten nur für diesen Ladepunkt.
                      </p>
                    </CardContent>
                  </Card>)}
                </>
              )}
            </TabsContent>

            {/* Access Control tab */}
            <TabsContent value="access" className="mt-6 space-y-6">
              {cpGroup ? (
                <Card>
                  <CardContent className="py-8">
                    <div className="flex flex-col items-center gap-3 text-center">
                      <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users className="h-6 w-6 text-primary" />
                      </div>
                      <div>
                        <p className="font-semibold text-base">Zugangssteuerung wird durch Gruppe gesteuert</p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Dieser Ladepunkt gehört zur Gruppe <strong>„{cpGroup.name}"</strong>. Die Zugangseinstellungen werden zentral für alle Ladepunkte der Gruppe verwaltet.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 w-full max-w-md mt-2">
                        <div className="border rounded-lg p-3 text-left">
                          <p className="text-xs text-muted-foreground">Freies Laden</p>
                          <p className="font-medium text-sm">{cpGroup.access_settings.free_charging ? "Erlaubt" : "Nicht erlaubt"}</p>
                        </div>
                        <div className="border rounded-lg p-3 text-left">
                          <p className="text-xs text-muted-foreground">Nutzergruppen-Beschränkung</p>
                          <p className="font-medium text-sm">{cpGroup.access_settings.user_group_restriction ? "Aktiv" : "Inaktiv"}</p>
                        </div>
                        <div className="border rounded-lg p-3 text-left col-span-2">
                          <p className="text-xs text-muted-foreground">Maximale Ladedauer</p>
                          <p className="font-medium text-sm">{cpGroup.access_settings.max_charging_duration_min} min</p>
                        </div>
                      </div>
                      <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/charging/points")}>
                        <ExternalLink className="h-3.5 w-3.5" /> Zur Gruppenkonfiguration
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Shield className="h-5 w-5" />
                        Autorisierung
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <AccessControlSettings
                        entityType="chargepoint"
                        entityId={cp.id}
                        settings={{
                          free_charging: (cp as any).access_settings?.free_charging ?? false,
                          user_group_restriction: (cp as any).access_settings?.user_group_restriction ?? false,
                          max_charging_duration_min: (cp as any).access_settings?.max_charging_duration_min ?? 480,
                        }}
                        isAdmin={isAdmin}
                        onSave={saveAccessSettings}
                      />
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <Bell className="h-5 w-5" />
                        Benachrichtigungen
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <FaultStatus cp={cp} />
                    </CardContent>
                  </Card>
                </>
              )}
            </TabsContent>

            <TabsContent value="utilization" className="mt-6 space-y-6">
              <UtilizationHeatmap sessions={sessions ?? []} />
              <RoiCard
                chargePointId={cp.id}
                sessions={(sessions ?? []).map((s) => ({ start_time: s.start_time, energy_kwh: s.energy_kwh }))}
                defaultSalePriceEurPerKwh={defaultSalePrice}
              />
            </TabsContent>

            <TabsContent value="maintenance" className="mt-6 space-y-6">
              <AutoRebootSettings
                chargePoint={cp}
                isAdmin={!!isAdmin}
                onSave={(patch) => updateChargePoint.mutate({ id: cp.id, ...patch } as any)}
              />
              <ChargePointFirmwareCard
                chargePointId={cp.id}
                vendor={cp.vendor ?? null}
                model={cp.model ?? null}
                currentFirmwareVersion={(cp as any).firmware_version ?? null}
              />
            </TabsContent>


            <TabsContent value="eichrecht" className="mt-6 space-y-4">
              <ChargePointEichrechtForm chargePointId={cp.id} />
              <p className="text-xs text-muted-foreground">
                Belege je Ladevorgang können Sie im Tab &quot;Ladevorgänge&quot; über die Schaltfläche &quot;OCMF&quot; herunterladen oder als
                Endkunden-Link teilen.
              </p>
            </TabsContent>
          </Tabs>

        </div>
      </main>

      <Dialog open={!!ocmfSessionId} onOpenChange={(o) => !o && setOcmfSessionId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Eichrechtskonformer Beleg</DialogTitle>
          </DialogHeader>
          {ocmfSessionId && <EichrechtTab sessionId={ocmfSessionId} />}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ChargePointDetail;
