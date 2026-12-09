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

/** OCPP-Ladepunkte zeigen alle Reiter; Modbus-Ladepunkte keine reinen OCPP-Reiter. */
export function visibleChargePointTabs(dataSource: string | null | undefined): ChargePointTab[] {
  return chargePointConnection(dataSource) === "ocpp"
    ? [...CHARGE_POINT_TABS]
    : CHARGE_POINT_TABS.filter((tab) => !OCPP_ONLY_TABS.includes(tab));
}
