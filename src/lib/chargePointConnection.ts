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
 * An die Vorlage gebunden: andere Hersteller und eine ELMI mit OCPP behalten die OCPP-Karten.
 */
export function usesStationEnergyManagement(cp: { data_source?: string | null; vendor?: string | null; model?: string | null } | null | undefined): boolean {
  return chargePointConnection(cp?.data_source) === "modbus" && isElmiChargePoint(cp);
}

/** OCPP-Ladepunkte zeigen alle Reiter; Modbus-Ladepunkte keine reinen OCPP-Reiter. */
export function visibleChargePointTabs(dataSource: string | null | undefined): ChargePointTab[] {
  return chargePointConnection(dataSource) === "ocpp"
    ? [...CHARGE_POINT_TABS]
    : CHARGE_POINT_TABS.filter((tab) => !OCPP_ONLY_TABS.includes(tab));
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

/** ELMI-Vorlage: die neue Abfolge gilt nur für diese Stationen. */
export function isElmiChargePoint(cp: { vendor?: string | null; model?: string | null } | null | undefined): boolean {
  return !!cp && /elmi/i.test(`${cp.vendor ?? ""} ${cp.model ?? ""}`);
}
