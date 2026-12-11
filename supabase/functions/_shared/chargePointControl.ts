import { stationConnectionOf, stationTemplateOf } from "./stationTemplates.ts";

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

type ControlRef = { data_source?: string | null; controlled_by_charge_point_id?: string | null; station_template?: string | null; ocpp_link?: string | null } | null | undefined;

/**
 * Station, die über OCPP nur ein Ladeprofil annimmt und nicht über Modbus geregelt wird (ELMI „Nur OCPP an AICONO“).
 * An sie sendet allein das gemeinsame Profil (`singleProfileRunner.ts`); alle anderen Regler überspringen sie.
 */
export function usesSingleOcppProfile(cp: ControlRef): boolean {
  return isOcppControlled(cp) && stationTemplateOf(cp)?.singleOcppProfile === true && stationConnectionOf(cp) === "ocpp_only";
}

/** Ladepunkte, an die die einzelnen OCPP-Regler eigene Ladeprofile senden dürfen. */
export function isProfileControlled(cp: ControlRef): boolean {
  return isOcppControlled(cp) && !usesSingleOcppProfile(cp);
}

/**
 * Die automatische Konfigurationsabfrage des OCPP-Servers fragt nur ab und ändert nichts: an jeder Station mit
 * Modbus-Regelung, an markierten Einträgen derselben Station und an jeder Vorlage mit nur einem OCPP-Profil (ELMI).
 */
export function configProbeReadOnly(cp: ControlRef): boolean {
  return !isOcppControlled(cp) || stationTemplateOf(cp)?.singleOcppProfile === true;
}
