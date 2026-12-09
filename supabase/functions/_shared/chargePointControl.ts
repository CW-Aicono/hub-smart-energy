/**
 * OCPP-Steuerdienste (Leistungsbegrenzung, Lastmanagement, PV-Überschuss, Günstig-Laden)
 * gelten nur für Ladepunkte mit OCPP-Verbindung. Modbus-Ladepunkte (Datenquelle „loxone“)
 * regelt ausschließlich das Energiemanagement der Station – genau ein Schreiber je Station.
 */
export function isOcppControlled(cp: { data_source?: string | null } | null | undefined): boolean {
  return !!cp && cp.data_source !== "loxone";
}
