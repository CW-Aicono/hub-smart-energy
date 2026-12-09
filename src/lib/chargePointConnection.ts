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
  return !!cp && chargePointConnection(cp.data_source) === "modbus" && /elmi/i.test(`${cp.vendor ?? ""} ${cp.model ?? ""}`);
}

/** OCPP-Ladepunkte zeigen alle Reiter; Modbus-Ladepunkte keine reinen OCPP-Reiter. */
export function visibleChargePointTabs(dataSource: string | null | undefined): ChargePointTab[] {
  return chargePointConnection(dataSource) === "ocpp"
    ? [...CHARGE_POINT_TABS]
    : CHARGE_POINT_TABS.filter((tab) => !OCPP_ONLY_TABS.includes(tab));
}
