// Every edge function that reads meter data with the service key, and how the
// meter visibility is kept (v1.70.0). A test fails when a function touches a
// meter table and is missing here, or lacks the marker of its mode.
export type MeterAccessMode =
  | "caller-rights"   // reads meter data with the caller's own rights (meterDataClient / callerMayReadMeter)
  | "sensor-filter"   // live sensor lists are filtered for the caller (withSensorEgressFilter / filterSensorsForCaller)
  | "creator-rights"  // no caller: the creator of the schedule decides (metersForReportCreator)
  | "totals-guard"    // writes a calculation; totals go back only to callers who see all meters (mayReturnTenantTotals)
  | "internal"        // cron / server only (rejectIfNotInternal)
  | "admin-only"      // refuses callers without an admin role
  | "device"          // gateways and stations with their own key; writes data, returns none to users
  | "no-meter-values";// returns counts or status only

export const METER_ACCESS_INVENTORY: Record<string, { mode: MeterAccessMode; marker: string; note: string }> = {
  "automation-ai-recommendations": { mode: "caller-rights", marker: "meterDataClient", note: "Zählerliste für die KI-Empfehlung" },
  "board-kpis": { mode: "caller-rights", marker: "meterDataClient", note: "Kennzahlen, Summen, PV-Ertrag" },
  "copilot-analysis": { mode: "caller-rights", marker: "meterDataClient", note: "Zähler, Lastgang, Tages- und Periodensummen" },
  "copilot-analytics": { mode: "caller-rights", marker: "meterDataClient", note: "Zähler, Tagessummen, Lastspitzen, PV" },
  "pv-forecast": { mode: "caller-rights", marker: "callerMayReadMeter", note: "POST: Hinweistext mit Ist-Erträgen nur bei lesbarem PV-Zähler" },
  "loxone-api": { mode: "sensor-filter", marker: "withSensorEgressFilter", note: "getSensorsCached, getSensors/refreshSensors, getSensorDetails, listAllSensors; readState nur intern" },
  "shelly-api": { mode: "sensor-filter", marker: "withSensorEgressFilter", note: "getSensorsCached, getSensors/refreshSensors; backfillRange nur intern" },
  "gateway-ws": { mode: "sensor-filter", marker: "withSensorEgressFilter", note: "getSensorsCached, getSensors" },
  "schneider-api": { mode: "sensor-filter", marker: "filterSensorsForCaller", note: "getSensors; poll/history schreiben nur" },
  "send-scheduled-report": { mode: "creator-rights", marker: "metersForReportCreator", note: "Berichte per E-Mail" },
  "ppa-settlement-calculate": { mode: "totals-guard", marker: "mayReturnTenantTotals", note: "Abrechnung je Vertrag" },
  "community-allocation-run": { mode: "totals-guard", marker: "mayReturnTenantTotals", note: "Zuteilungslauf" },
  "bridge-aggregator": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "brighthub-periodic-sync": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "gap-backfill-scheduler": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "peak-shaving-scheduler": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "ppa-alert-check": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "shelly-periodic-sync": { mode: "internal", marker: "rejectIfNotInternal", note: "Zeitplaner" },
  "collect-metrics": { mode: "admin-only", marker: "super_admin", note: "nur Admins" },
  "meters-duplicates-scan": { mode: "admin-only", marker: "super_admin", note: "nur Portal-Admins" },
  "savings-share-baseline": { mode: "admin-only", marker: "super_admin", note: "nur Portal-Admins" },
  "savings-share-calculate": { mode: "admin-only", marker: "super_admin", note: "nur Portal-Admins" },
  "storage-control": { mode: "admin-only", marker: "canAdminTenant", note: "nur Tenant-Admins" },
  "gateway-ingest": { mode: "device", marker: "GATEWAY_API_KEY", note: "Datenannahme der Gateways" },
  "mqtt-discovery": { mode: "device", marker: "GATEWAY_API_KEY", note: "Geräteerkennung" },
  "ocpp-persistent-api": { mode: "device", marker: "OCPP", note: "OCPP-Server" },
  "brighthub-sync": { mode: "no-meter-values", marker: "brighthub_settings", note: "Übertragung an BrightHub, vom Tenant eingerichtet; Antwort ohne Messwerte an den Aufrufer" },
  "sentron-poc3000-api": { mode: "no-meter-values", marker: "readingsCount", note: "Abruf schreibt Messwerte, Antwort nur Anzahl" },
  "gateway-worker-status": { mode: "no-meter-values", marker: "inserts_last_5min", note: "nur Anzahl der Schreibvorgänge" },
  "pitch-stats": { mode: "no-meter-values", marker: "PITCH_API_KEY", note: "nur Anzahlen, eigener Schlüssel" },
};
