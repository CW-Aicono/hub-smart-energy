/**
 * OCPP-Steuerdienste (Leistungsbegrenzung, Lastmanagement, PV-Überschuss, Günstig-Laden, Netzbetreiber-Abregelung)
 * gelten nur für Ladepunkte mit OCPP-Regelung. Modbus-Ladepunkte (Datenquelle „loxone“) regelt ausschließlich
 * das Energiemanagement der Station – genau ein Schreiber je Station. Dasselbe gilt für Einträge mit der
 * Markierung `controlled_by_charge_point_id`: sie sind dieselbe physische Station wie ein Modbus-Ladepunkt.
 * Die Datenbank setzt dieselbe Regel auf `pending_ocpp_commands` durch (charge_point_modbus_controlled).
 */
export function isOcppControlled(
  cp: { data_source?: string | null; controlled_by_charge_point_id?: string | null } | null | undefined,
): boolean {
  return !!cp && cp.data_source !== "loxone" && !cp.controlled_by_charge_point_id;
}
