import { useState, useMemo, Fragment } from "react";
import { MeterQrCode } from "@/components/integrations/MeterQrCode";
import { EditMeterDialog } from "@/components/locations/EditMeterDialog";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useLocations } from "@/hooks/useLocations";
import { useMeters, Meter } from "@/hooks/useMeters";
import { useMeterReadings } from "@/hooks/useMeterReadings";
import { useUserRole } from "@/hooks/useUserRole";
import { useLoxoneSensorsMulti } from "@/hooks/useLoxoneSensors";
import { useIntegrations } from "@/hooks/useIntegrations";
import { useTranslation } from "@/hooks/useTranslation";
import { formatEnergy } from "@/lib/formatEnergy";
import DashboardSidebar from "@/components/dashboard/DashboardSidebar";
import { AddMeterReadingDialog } from "@/components/meters/AddMeterReadingDialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SortableHead, useSortableData } from "@/components/ui/sortable-head";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";
import { Gauge, ClipboardEdit, Filter, QrCode, Pencil, Archive, ArchiveRestore, Trash2, Eye, EyeOff, CheckCircle2, FlaskConical, ChevronDown, ChevronRight } from "lucide-react";
import { format } from "date-fns";
import { de, enUS, es, nl } from "date-fns/locale";
import { ENERGY_TYPE_LABELS, ENERGY_BADGE_CLASSES } from "@/lib/energyTypeColors";
import { confirmDialog } from "@/components/ui/confirm-dialog";
import { SimulationMeterControl } from "@/components/meters/SimulationMeterControl";
import { useSimulationMeterValue } from "@/hooks/useSimulationMeter";
import { VirtualBalanceBreakdown } from "@/components/meters/VirtualBalanceBreakdown";
import { RowActions } from "@/components/ui/row-actions";

function SimulationLiveValueCell({ meter }: { meter: Meter }) {
  const { value, loaded } = useSimulationMeterValue(meter.id);
  const unit = meter.sim_unit || meter.unit || "";
  const step = Number(meter.sim_step ?? 0.1);
  if (!loaded && value == null) {
    return <span className="text-xs text-muted-foreground">–</span>;
  }
  const v = value ?? 0;
  return (
    <span className="text-sm tabular-nums">
      {v.toLocaleString("de-DE", { maximumFractionDigits: step < 1 ? 2 : 0 })} {unit}
      <span className="text-muted-foreground ml-1 text-xs">(TEST)</span>
    </span>
  );
}



const MetersOverview = () => {
  const { user, loading: authLoading } = useAuth();
  const { locations, loading: locationsLoading } = useLocations();
  const { meters, loading: metersLoading, updateMeter, archiveMeter, deleteMeter } = useMeters();
  const { readings, loading: readingsLoading, addReading, deleteReading } = useMeterReadings();
  const { isAdmin } = useUserRole();
  const { t, language } = useTranslation();
  const dateLocale = language === "en" ? enUS : language === "es" ? es : language === "nl" ? nl : de;

  // Collect unique integration IDs from automatic meters for live sensor queries
  const autoIntegrationIds = useMemo(() => {
    const ids = new Set<string>();
    meters.forEach((m) => {
      if (m.capture_type === "automatic" && m.location_integration_id) {
        ids.add(m.location_integration_id);
      }
    });
    return Array.from(ids);
  }, [meters]);

  const sensorQueries = useLoxoneSensorsMulti(autoIntegrationIds);

  // Build a map: sensor_uuid -> sensor data
  const sensorMap = useMemo(() => {
    const map = new Map<string, any>();
    autoIntegrationIds.forEach((intId, idx) => {
      const q = sensorQueries[idx];
      if (q?.data) {
        q.data.forEach((s) => map.set(`${intId}::${s.id}`, s));
      }
    });
    return map;
  }, [autoIntegrationIds, sensorQueries]);

  const [selectedLocationId, setSelectedLocationId] = useState<string>("all");
  const [readingDialogMeter, setReadingDialogMeter] = useState<Meter | null>(null);
  const [qrMeter, setQrMeter] = useState<Meter | null>(null);
  const [editingMeter, setEditingMeter] = useState<Meter | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedEnergyType, setSelectedEnergyType] = useState<string>("all");
  const [selectedCaptureType, setSelectedCaptureType] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedSim, setExpandedSim] = useState<Set<string>>(new Set());
  const [expandedVirtual, setExpandedVirtual] = useState<Set<string>>(new Set());


  const normalizedSearch = searchQuery.trim().toLowerCase();
  const locationFiltered = meters.filter((m) => {
    const dt = (m as any).device_type;
    if (dt && dt !== "meter") return false;
    if (selectedLocationId !== "all" && m.location_id !== selectedLocationId) return false;
    if (selectedEnergyType !== "all" && m.energy_type !== selectedEnergyType) return false;
    if (selectedCaptureType !== "all" && m.capture_type !== selectedCaptureType) return false;
    if (normalizedSearch) {
      const locName = locations.find((l) => l.id === m.location_id)?.name ?? "";
      const haystack = `${m.name ?? ""} ${m.meter_number ?? ""} ${locName} ${m.notes ?? ""} ${m.energy_type ?? ""}`.toLowerCase();
      if (!haystack.includes(normalizedSearch)) return false;
    }
    return true;
  });

  const activeMeters = locationFiltered.filter((m) => !m.is_archived);
  const archivedMeters = locationFiltered.filter((m) => m.is_archived);
  const filteredMeters = showArchived ? archivedMeters : activeMeters;
  type SortKey = "name" | "location" | "meter_number" | "energy_type" | "capture" | "last_reading";
  const { sorted, sort, toggle } = useSortableData<Meter, SortKey>(filteredMeters, (m, k) => {
    switch (k) {
      case "name": return m.name;
      case "location": return getLocationName(m.location_id);
      case "meter_number": return m.meter_number || "";
      case "energy_type": return m.energy_type;
      case "capture": return m.capture_type;
      case "last_reading": return getLastReadingForMeter(m.id)?.reading_date || "";
      default: return null;
    }
  });


  const getLocationName = (locationId: string) =>
    locations.find((l) => l.id === locationId)?.name || "–";

  const getLastReadingForMeter = (meterId: string) => {
    const meterReadings = readings
      .filter((r) => r.meter_id === meterId)
      .sort((a, b) => b.reading_date.localeCompare(a.reading_date));
    return meterReadings[0] ?? null;
  };

  // Frühe Rückgaben erst nach allen Hooks (sonst ändert sich die Hook-Reihenfolge beim Laden).
  if (authLoading || locationsLoading) {
    return (
      <div className="flex flex-col md:flex-row min-h-screen bg-background">
        <DashboardSidebar />
        <main className="flex-1 overflow-auto p-3 md:p-6">
          <Skeleton className="h-8 w-64 mb-6" />
          <Skeleton className="h-96" />
        </main>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-background">
      <DashboardSidebar />
      <main className="flex-1 overflow-auto">
        <header className="border-b p-4 md:p-6">
          <h1 className="text-2xl font-display font-bold flex items-center gap-2">
            <Gauge className="h-6 w-6 text-primary" />
            {t("meters.title" as any)}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("meters.subtitle" as any)}
          </p>
        </header>

        <div className="p-6 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm flex items-center gap-2">
                <Filter className="h-4 w-4" />
                {t("meters.filterLocation" as any)}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Suchen nach Name, Zählernummer, Liegenschaft…"
                  className="pl-9 pr-9"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
                    aria-label="Suche zurücksetzen"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-4">
                <Select value={selectedLocationId} onValueChange={setSelectedLocationId}>
                  <SelectTrigger className="w-[220px]">
                    <SelectValue placeholder={t("meters.selectLocation" as any)} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("meters.allProperties" as any)}</SelectItem>
                    {locations.map((loc) => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={selectedEnergyType} onValueChange={setSelectedEnergyType}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder={t("meters.energyType" as any)} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("meters.allEnergyTypes" as any)}</SelectItem>
                    <SelectItem value="strom">{t("liveValues.strom" as any)}</SelectItem>
                    <SelectItem value="gas">{t("liveValues.gas" as any)}</SelectItem>
                    <SelectItem value="waerme">{t("liveValues.waerme" as any)}</SelectItem>
                    <SelectItem value="wasser">{t("liveValues.wasser" as any)}</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={selectedCaptureType} onValueChange={setSelectedCaptureType}>
                  <SelectTrigger className="w-[180px]">
                    <SelectValue placeholder={t("meters.capture" as any)} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("meters.allCaptures" as any)}</SelectItem>
                    <SelectItem value="manual">{t("common.manual" as any)}</SelectItem>
                    <SelectItem value="automatic">{t("common.automatic" as any)}</SelectItem>
                    <SelectItem value="virtual">Virtuell</SelectItem>
                    <SelectItem value="simulation">Testzähler</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Meters Table */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">
                  {showArchived ? t("meters.archivedMeters" as any) : t("meters.metersLabel" as any)} ({filteredMeters.length})
                </CardTitle>
                {(archivedMeters.length > 0 || showArchived) && (
                  <Button variant="ghost" size="sm" className="gap-1.5 text-xs" onClick={() => setShowArchived(!showArchived)}>
                    {showArchived ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                    {showArchived ? `${t("meters.showActive" as any)} (${activeMeters.length})` : `${t("meters.archive" as any)} (${archivedMeters.length})`}
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {metersLoading || readingsLoading ? (
                <Skeleton className="h-32" />
              ) : filteredMeters.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">
                  {showArchived ? t("meters.noArchived" as any) : t("meters.noMeters" as any)}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortableHead label={t("common.name" as any)} sortKey="name" sort={sort} onToggle={toggle} />
                      <SortableHead label={t("meters.property" as any)} sortKey="location" sort={sort} onToggle={toggle} />
                      <SortableHead label={t("meters.meterNumber" as any)} sortKey="meter_number" sort={sort} onToggle={toggle} />
                      <SortableHead label={t("meters.energyType" as any)} sortKey="energy_type" sort={sort} onToggle={toggle} />
                      <SortableHead label={t("meters.capture" as any)} sortKey="capture" sort={sort} onToggle={toggle} />
                      <SortableHead label={t("meters.lastReading" as any)} sortKey="last_reading" sort={sort} onToggle={toggle} />
                      <TableHead className="w-56" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sorted.map((m) => {
                      const lastReading = getLastReadingForMeter(m.id);
                      const isManual = m.capture_type === "manual";
                      const isSimulation = m.capture_type === "simulation";
                      const isVirtual = m.capture_type === "virtual";
                      const isExpanded = expandedSim.has(m.id);
                      const isVirtualExpanded = expandedVirtual.has(m.id);
                      const captureLabel = isSimulation
                        ? "TEST"
                        : isVirtual
                          ? "Virtuell"
                          : isManual
                            ? t("common.manual" as any)
                            : t("common.automatic" as any);
                      return (
                        <Fragment key={m.id}>
                          <TableRow key={m.id} className={m.is_archived ? "opacity-60" : ""}>
                            <TableCell className="font-medium">
                              <span className="inline-flex items-center gap-1.5">
                                {(isSimulation || isVirtual) && (
                                  <button
                                    type="button"
                                    className="inline-flex"
                                    onClick={() => {
                                      if (isSimulation) {
                                        const next = new Set(expandedSim);
                                        if (next.has(m.id)) next.delete(m.id);
                                        else next.add(m.id);
                                        setExpandedSim(next);
                                      } else {
                                        const next = new Set(expandedVirtual);
                                        if (next.has(m.id)) next.delete(m.id);
                                        else next.add(m.id);
                                        setExpandedVirtual(next);
                                      }
                                    }}
                                    title={
                                      (isSimulation ? isExpanded : isVirtualExpanded)
                                        ? "Einklappen"
                                        : isVirtual
                                          ? "Live-Bilanz öffnen"
                                          : "Slider öffnen"
                                    }
                                  >
                                    {(isSimulation ? isExpanded : isVirtualExpanded) ? (
                                      <ChevronDown className="h-4 w-4" />
                                    ) : (
                                      <ChevronRight className="h-4 w-4" />
                                    )}
                                  </button>
                                )}
                                {isSimulation && (
                                  <FlaskConical className="h-4 w-4 text-amber-600" aria-label="Testzähler" />
                                )}
                                {isAdmin && !m.is_archived ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditingMeter(m)}
                                    className="text-left font-medium hover:underline focus:outline-none focus-visible:underline"
                                  >
                                    {m.name}
                                  </button>
                                ) : (
                                  m.name
                                )}
                                {(m as any).setup_validated_at && (
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <span className="inline-flex cursor-help">
                                        <CheckCircle2
                                          className="h-4 w-4 text-[hsl(152_55%_42%)]"
                                          aria-label="Einrichtung validiert"
                                        />
                                      </span>
                                    </TooltipTrigger>
                                    <TooltipContent side="top">
                                      <p className="text-xs">
                                        Einrichtung validiert am{" "}
                                        {new Date((m as any).setup_validated_at).toLocaleString("de-DE")}
                                        {(m as any).setup_validated_by_email
                                          ? ` von ${(m as any).setup_validated_by_email}`
                                          : ""}
                                      </p>
                                    </TooltipContent>
                                  </Tooltip>
                                )}
                              </span>
                            </TableCell>

                            <TableCell>{getLocationName(m.location_id)}</TableCell>
                            <TableCell>{m.meter_number || "–"}</TableCell>
                            <TableCell>
                              <Badge variant="outline" className={ENERGY_BADGE_CLASSES[m.energy_type] || ""}>
                                {ENERGY_TYPE_LABELS[m.energy_type] || m.energy_type}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {isSimulation ? (
                                <Badge className="bg-amber-500 hover:bg-amber-500 text-white border-amber-600">
                                  <FlaskConical className="h-3 w-3 mr-1" />
                                  TEST
                                </Badge>
                              ) : (
                                <Badge variant={isManual ? "secondary" : "default"}>
                                  {captureLabel}
                                </Badge>
                              )}
                              {(m as any).source_charge_point_id && (
                                <Badge variant="outline" className="ml-1">{t("mm.chargePointMeter" as any)}</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              {isSimulation ? (
                                <SimulationLiveValueCell meter={m} />
                              ) : (() => {
                                // For automatic meters: show live meter reading from gateway
                                if (!isManual && m.location_integration_id && m.sensor_uuid) {
                                  const sensor = sensorMap.get(`${m.location_integration_id}::${m.sensor_uuid}`);
                                  if (sensor) {
                                    const rawVal = sensor.secondaryValue != null && sensor.secondaryValue !== ""
                                      ? (typeof sensor.secondaryValue === "number" ? sensor.secondaryValue : parseFloat(String(sensor.secondaryValue).replace(/\./g, "").replace(",", ".")))
                                      : null;
                                    if (rawVal != null && !isNaN(rawVal)) {
                                      const unit = m.unit || sensor.secondaryUnit;
                                      return (
                                        <span className="text-sm">
                                          {rawVal.toLocaleString("de-DE", { maximumFractionDigits: 2 })} {unit}
                                          <span className="text-muted-foreground ml-1 text-xs">({t("meters.live" as any)})</span>
                                        </span>
                                      );
                                    }
                                  }
                                }
                                return lastReading ? (
                                  <span className="text-sm">
                                    {lastReading.value.toLocaleString("de-DE")} {m.unit}
                                      <span className="text-muted-foreground ml-1 text-xs">
                                        ({format(new Date(lastReading.reading_date), "dd.MM.yy", { locale: dateLocale })})
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-xs text-muted-foreground">–</span>
                                );
                              })()}
                            </TableCell>
                            <TableCell>
                              <RowActions
                                items={[
                                  {
                                    label: t("meters.read" as any),
                                    icon: ClipboardEdit,
                                    onClick: () => setReadingDialogMeter(m),
                                    hidden: m.is_archived || !isManual,
                                  },
                                  {
                                    label: "QR-Code",
                                    icon: QrCode,
                                    onClick: () => setQrMeter(m),
                                    hidden: m.is_archived || isSimulation,
                                  },
                                  {
                                    label: t("common.edit"),
                                    icon: Pencil,
                                    onClick: () => setEditingMeter(m),
                                    hidden: !isAdmin || m.is_archived,
                                  },
                                  {
                                    label: "Wiederherstellen",
                                    icon: ArchiveRestore,
                                    onClick: () => archiveMeter(m.id, false),
                                    hidden: !isAdmin || !m.is_archived,
                                  },
                                  {
                                    label: "Archivieren",
                                    icon: Archive,
                                    onClick: () => archiveMeter(m.id, true),
                                    hidden: !isAdmin || m.is_archived,
                                  },
                                  {
                                    label: t("common.delete"),
                                    icon: Trash2,
                                    variant: "destructive",
                                    onClick: async () => {
                                      const ok = await confirmDialog({
                                        title: "Zähler endgültig löschen?",
                                        description: `Möchten Sie "${m.name}" endgültig löschen? Historische Messwerte bleiben erhalten, sind aber nicht mehr dieser Messstelle zugeordnet.`,
                                        confirmLabel: "Endgültig löschen",
                                      });
                                      if (ok) deleteMeter(m.id);
                                    },
                                    hidden: !isAdmin || !m.is_archived,
                                  },
                                ]}
                              />
                            </TableCell>
                          </TableRow>
                          {isSimulation && isExpanded && (
                            <TableRow key={`${m.id}-sim`}>
                              <TableCell colSpan={7} className="bg-muted/30 p-3">
                                <SimulationMeterControl meter={m} />
                              </TableCell>
                            </TableRow>
                          )}
                          {isVirtual && isVirtualExpanded && (
                            <TableRow key={`${m.id}-vbal`}>
                              <TableCell colSpan={7} className="bg-muted/30 p-3">
                                <VirtualBalanceBreakdown meter={m} allMeters={meters} />
                              </TableCell>
                            </TableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Reading dialog */}
        {readingDialogMeter && (
          <AddMeterReadingDialog
            open={!!readingDialogMeter}
            onOpenChange={(open) => {
              if (!open) setReadingDialogMeter(null);
            }}
            meterName={`${readingDialogMeter.name}${readingDialogMeter.meter_number ? ` (${readingDialogMeter.meter_number})` : ""}`}
            meterUnit={readingDialogMeter.unit}
            lastReading={getLastReadingForMeter(readingDialogMeter.id)}
            readings={readings.filter((r) => r.meter_id === readingDialogMeter.id)}
            onDeleteReading={deleteReading}
            onSubmit={async (data) => {
              return await addReading({
                meter_id: readingDialogMeter.id,
                ...data,
              });
            }}
          />
        )}

        {/* Edit Meter Dialog */}
        {editingMeter && (
          <EditMeterDialog
            meter={editingMeter}
            open={!!editingMeter}
            onOpenChange={(open) => { if (!open) setEditingMeter(null); }}
            onSave={async (id, updates) => { await updateMeter(id, updates); }}
          />
        )}

        {/* Meter QR Code Dialog */}
        {qrMeter && (
          <MeterQrCode
            meter={qrMeter}
            open={!!qrMeter}
            onOpenChange={(open) => !open && setQrMeter(null)}
          />
        )}
      </main>
    </div>
  );
};

export default MetersOverview;
