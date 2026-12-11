import { isElmiTemplate, stationConnectionOf, type StationConnection } from "../../supabase/functions/_shared/stationTemplates";
export type { StationConnection } from "../../supabase/functions/_shared/stationTemplates";

/** Verbindungsart eines Ladepunkts: OCPP oder Modbus (über Loxone Miniserver bzw. AICONO Gateway). */
export type ChargePointConnection = "ocpp" | "modbus";

export const CHARGE_POINT_TABS = [
  "overview", "sessions", "ocpp-log", "details", "energy", "access", "utilization", "maintenance", "eichrecht",
] as const;
export type ChargePointTab = (typeof CHARGE_POINT_TABS)[number];

/** Reiter, die nur mit einer OCPP-Verbindung etwas anzeigen oder bewirken. */
const OCPP_ONLY_TABS: ChargePointTab[] = ["ocpp-log", "access", "maintenance", "eichrecht"];

/** Ein Ladepunkt mit Datenquelle „loxone“ arbeitet ohne OCPP (Modbus vor Ort, Heartbeat statt OCPP-Verbindung). */
export function chargePointConnection(dataSource: string | null | undefined): ChargePointConnection {
  return dataSource === "loxone" ? "modbus" : "ocpp";
}

/**
 * ELMI über Modbus: das Energiemanagement läuft über die gemeinsame Karte der Station (Register 1200).
 * Leistungsbegrenzung, Lastmanagement, PV-Überschuss und Günstig-Laden per OCPP wirken dort nicht und werden ausgeblendet.
 * An die Vorlage gebunden: andere Vorlagen behalten die OCPP-Karten, eine ELMI nur mit OCPP zeigt nur die Leistungsbegrenzung.
 */
export function usesStationEnergyManagement(cp: { data_source?: string | null; station_template?: string | null } | null | undefined): boolean {
  return chargePointConnection(cp?.data_source) === "modbus" && isElmiChargePoint(cp);
}

/** OCPP-Verbindung einer Station: keine, an AICONO oder an ein fremdes Backend. */
export type OcppLink = "none" | "aicono" | "external";

/**
 * Anbindung der Station. `data_source` bleibt die Quelle der Regelung (Modbus oder OCPP),
 * `ocpp_link` sagt, wohin die Station per OCPP verbunden ist. Ohne Modbus-Regelung immer „aicono“.
 */
export function ocppLinkOf(cp: { data_source?: string | null; ocpp_link?: string | null } | null | undefined): OcppLink {
  if (chargePointConnection(cp?.data_source) === "ocpp") return "aicono";
  return cp?.ocpp_link === "aicono" || cp?.ocpp_link === "external" ? cp.ocpp_link : "none";
}

/** Die vier Anbindungen einer Station. */
export function stationConnection(cp: { data_source?: string | null; ocpp_link?: string | null } | null | undefined): StationConnection {
  return stationConnectionOf(cp);
}

/** Woher der Zustand der Anschlüsse kommt. */
export type StateSource = "ocpp" | "modbus";

/**
 * Ein Schreiber je Wert: Bei Modbus + OCPP an AICONO gilt für den Zustand der Anschlüsse OCPP, solange die Station
 * per OCPP verbunden ist; ist OCPP getrennt, zeigt die Anzeige ersatzweise die Modbus-Werte – ohne den gespeicherten
 * Zustand zu überschreiben. Ohne OCPP an AICONO kommt der Zustand immer aus Modbus.
 */
export function connectorStateSource(cp: { data_source?: string | null; ocpp_link?: string | null } | null | undefined, ocppOnline: boolean): StateSource {
  const c = stationConnection(cp);
  if (c === "ocpp_only") return "ocpp";
  return c === "modbus_ocpp_aicono" && ocppOnline ? "ocpp" : "modbus";
}

/** Ladevorgänge bildet AICONO selbst aus Modbus, solange die Station nicht per OCPP an AICONO meldet. */
export function sessionsFromModbus(cp: { data_source?: string | null; ocpp_link?: string | null } | null | undefined): boolean {
  const c = stationConnection(cp);
  return c === "modbus_only" || c === "modbus_ocpp_external";
}

/**
 * OCPP-Ladepunkte und Modbus-Stationen mit OCPP an AICONO zeigen alle Reiter;
 * Modbus-Stationen ohne OCPP an AICONO keine reinen OCPP-Reiter. Bei „fremdes Backend“ bleibt der Reiter „OCPP“
 * sichtbar, zeigt aber nur den Hinweis, dass AICONO keine OCPP-Daten erhält.
 */
export function visibleChargePointTabs(dataSource: string | null | undefined, ocppLink?: string | null): ChargePointTab[] {
  const link = ocppLinkOf({ data_source: dataSource, ocpp_link: ocppLink });
  if (link === "aicono") return [...CHARGE_POINT_TABS];
  return CHARGE_POINT_TABS.filter((tab) => !OCPP_ONLY_TABS.includes(tab) || (tab === "ocpp-log" && link === "external"));
}

/** Einstellungen, OCPP-Daten und Verlauf gibt es nur, wenn die Station per OCPP an AICONO meldet. */
export function showsOcppTabContent(cp: { data_source?: string | null; ocpp_link?: string | null } | null | undefined): boolean {
  return ocppLinkOf(cp) === "aicono";
}

/** Abschnitte der Energiemanagement-Seite einer ELMI-Station, in der Reihenfolge der Einrichtung. */
export const STATION_ENERGY_SECTIONS = [
  "source", "miniserver", "powerSensors", "energySensor", "limits", "battery", "pv", "priority", "mode", "storage", "registers", "history",
] as const;
export type StationEnergySection = (typeof STATION_ENERGY_SECTIONS)[number];

/** Nur mit Batteriespeicher sichtbar: Vorrangwahl und der Bereich „Energiemanagement Speicher“ (Wochenplan mit allen Betriebsarten). */
const BATTERY_ONLY_SECTIONS: StationEnergySection[] = ["priority", "storage"];
/** Nur ohne Batteriespeicher: verkürzter Wochenplan mit PV-Überschuss (`pv`) und die eigene Karte „Regelung“ (`mode`). */
const STATION_ONLY_SECTIONS: StationEnergySection[] = ["pv", "mode"];

/**
 * Sichtbare Abschnitte: OCPP endet nach der Datenquelle; Modbus zeigt die ganze Abfolge,
 * ohne Speicher entfällt alles, was den Akku steuert oder abfragt.
 */
export function stationEnergySections(o: { dataSource: string | null | undefined; hasBattery: boolean }): StationEnergySection[] {
  if (chargePointConnection(o.dataSource) === "ocpp") return ["source"];
  // Mit Speicher sitzen „Automatik/Manuell“, Wochenplan und PV-Überschuss im Bereich „Energiemanagement Speicher“.
  return STATION_ENERGY_SECTIONS.filter((s) => !(o.hasBattery ? STATION_ONLY_SECTIONS : BATTERY_ONLY_SECTIONS).includes(s));
}

/** Registergruppen, die ohne Batteriespeicher nichts anzeigen. */
export function hiddenRegisterGroups(hasBattery: boolean): string[] {
  return hasBattery ? [] : ["battery", "inverter"];
}

/** ELMI-Station: erkannt an der Vorlage (`station_template`), nicht am Namen. */
export function isElmiChargePoint(cp: { station_template?: string | null } | null | undefined): boolean {
  return isElmiTemplate(cp);
}
