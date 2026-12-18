/**
 * Wechsel der Anbindung einer Station – die Reihenfolge der Schritte als reine Logik, geteilt von Server, Oberfläche und Vitest.
 *  - „Nur OCPP“ → mit Modbus: erst alle Ladeprofile von AICONO löschen und die Bestätigung der Station abwarten, dann umstellen.
 *  - mit Modbus → „Nur OCPP“: erst den Heartbeat stoppen, dann Sollwert 0 senden und die Regelung ausschalten, dann umstellen.
 * Die Datenbank setzt dieselbe Reihenfolge durch (enforce_station_connection_change).
 */
import { connectionFields, templateAllowsConnection, type StationConnection } from "./stationTemplates.ts";

export type ConnectionChangeStep =
  | "clear_ocpp_profiles" | "confirm_profiles_cleared"
  | "stop_heartbeat" | "send_zero_setpoint" | "stop_station_control"
  | "require_no_open_ocpp_session" | "close_modbus_sessions" | "switch";

const hasModbus = (c: StationConnection) => c !== "ocpp_only";
/** Ladevorgänge bildet AICONO selbst aus Modbus. */
const modbusSessions = (c: StationConnection) => c === "modbus_only" || c === "modbus_ocpp_external";
/** Die Station meldet per OCPP an AICONO. */
export const ocppToAicono = (c: StationConnection) => c === "ocpp_only" || c === "modbus_ocpp_aicono";

/** Schritte in der Reihenfolge der Ausführung; leer = keine Änderung. „switch“ ist das Umstellen selbst. */
export function connectionChangeSteps(from: StationConnection, to: StationConnection): ConnectionChangeStep[] {
  if (from === to) return [];
  const steps: ConnectionChangeStep[] = [];
  if (!hasModbus(from) && hasModbus(to)) steps.push("clear_ocpp_profiles", "confirm_profiles_cleared");
  if (hasModbus(from) && !hasModbus(to)) steps.push("stop_heartbeat", "send_zero_setpoint", "stop_station_control");
  if (ocppToAicono(from) && !ocppToAicono(to)) steps.push("require_no_open_ocpp_session");
  steps.push("switch");
  if (modbusSessions(from) && !modbusSessions(to)) steps.push("close_modbus_sessions");
  return steps;
}

export type ConnectionChangeError =
  | "template_missing" | "connection_not_allowed" | "marked_entry" | "archived"
  | "ocpp_id_required" | "ocpp_id_invalid" | "miniserver_required";

export const OCPP_ID_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;
/** Interne Kennung eines Modbus-Ladepunkts ohne OCPP an AICONO – keine Ladepunkt-ID einer Station. */
export const isInternalOcppId = (id: string | null | undefined) => !id || id.startsWith("lox-");

export interface ConnectionChangeInput {
  template: string | null | undefined;
  from: StationConnection;
  to: StationConnection;
  /** Bisherige Ladepunkt-ID und Miniserver des Ladepunkts. */
  currentOcppId: string | null | undefined;
  currentIntegrationId: string | null | undefined;
  /** Neue Angaben aus dem Dialog. */
  ocppId?: string | null;
  integrationId?: string | null;
  marked?: boolean;
  archived?: boolean;
}

/** Braucht der Wechsel eine Ladepunkt-ID bzw. einen Miniserver, die der Ladepunkt noch nicht hat? */
export function connectionChangeNeeds(i: Pick<ConnectionChangeInput, "to" | "currentOcppId" | "currentIntegrationId">): { ocppId: boolean; miniserver: boolean } {
  return {
    ocppId: ocppToAicono(i.to) && isInternalOcppId(i.currentOcppId),
    miniserver: hasModbus(i.to) && !i.currentIntegrationId,
  };
}

export function connectionChangeErrors(i: ConnectionChangeInput): ConnectionChangeError[] {
  const errors: ConnectionChangeError[] = [];
  if (i.marked) errors.push("marked_entry");
  if (i.archived) errors.push("archived");
  if (!i.template) errors.push("template_missing");
  else if (!templateAllowsConnection(i.template, i.to)) errors.push("connection_not_allowed");
  const needs = connectionChangeNeeds(i);
  const ocppId = (i.ocppId ?? "").trim();
  if (needs.ocppId && !ocppId) errors.push("ocpp_id_required");
  if (ocppId && (!OCPP_ID_PATTERN.test(ocppId) || isInternalOcppId(ocppId))) errors.push("ocpp_id_invalid");
  if (needs.miniserver && !i.integrationId) errors.push("miniserver_required");
  return errors;
}

/** Felder am Ladepunkt nach dem Umstellen. Eine vorhandene Ladepunkt-ID bleibt erhalten. */
export function connectionChangePatch(i: ConnectionChangeInput): Record<string, unknown> {
  const needs = connectionChangeNeeds(i);
  const ocppId = (i.ocppId ?? "").trim();
  return {
    ...connectionFields(i.to),
    ...(ocppToAicono(i.to) && ocppId && (needs.ocppId || ocppId !== i.currentOcppId) ? { ocpp_id: ocppId } : {}),
    // Mit OCPP an AICONO meldet sich die Station mit Passwort an; es wird danach im Reiter „OCPP“ erzeugt.
    ...(ocppToAicono(i.to) && !ocppToAicono(i.from) ? { auth_required: true, connection_protocol: "wss" } : {}),
    ...(hasModbus(i.to) && needs.miniserver ? { loxone_integration_id: i.integrationId } : {}),
  };
}
