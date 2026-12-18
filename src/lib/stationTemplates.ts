import { connectionFields, templateAllowsConnection, type StationConnection, type StationTemplate } from "../../supabase/functions/_shared/stationTemplates";
import { isInternalOcppId, OCPP_ID_PATTERN, ocppToAicono } from "../../supabase/functions/_shared/stationConnectionChange";

/** Anbindungen, die beim Anlegen wählbar sind: alle vier. Die Vorlage bestimmt, welche davon eine Station kann. */
export const CONNECTION_AVAILABLE: Record<StationConnection, boolean> = {
  modbus_only: true, modbus_ocpp_external: true, ocpp_only: true, modbus_ocpp_aicono: true,
};

/** Angaben im dritten Schritt von „Ladepunkt hinzufügen“. */
export interface StationForm {
  connection: StationConnection;
  name: string;
  usageType: "private" | "public";
  /** Modbus: Miniserver der Station (bestimmt auch den Standort). */
  integrationId: string;
  /** Nur OCPP: Standort der Station. */
  locationId: string;
  /** OCPP an AICONO (mit oder ohne Modbus): Ladepunkt-ID der Station. */
  ocppId: string;
}
export const STATION_FORM_EMPTY: StationForm = { connection: "modbus_ocpp_external", name: "", usageType: "private", integrationId: "", locationId: "", ocppId: "" };

export type StationFormError = "name_required" | "miniserver_required" | "ocpp_id_required" | "ocpp_id_invalid" | "connection_unavailable";

export function stationFormErrors(f: StationForm): StationFormError[] {
  const errors: StationFormError[] = [];
  if (!f.name.trim()) errors.push("name_required");
  if (!CONNECTION_AVAILABLE[f.connection]) errors.push("connection_unavailable");
  if (f.connection !== "ocpp_only" && !f.integrationId) errors.push("miniserver_required");
  if (ocppToAicono(f.connection)) {
    const id = f.ocppId.trim();
    if (!id) errors.push("ocpp_id_required");
    else if (!OCPP_ID_PATTERN.test(id) || isInternalOcppId(id)) errors.push("ocpp_id_invalid");
  }
  return errors;
}

/**
 * Zeile für einen neuen Ladepunkt aus Vorlage, Anbindung und Angaben. Stecker, Anschlüsse und Leistung kommen aus der Vorlage.
 * Wirft, wenn die Vorlage die Anbindung nicht kann – die Datenbank prüft dasselbe.
 */
export function newStationRow(tpl: StationTemplate, f: StationForm, ctx: { tenantId: string; miniserverLocationId: string | null; now?: number }) {
  if (!tpl.defaults) throw new Error("template_not_guided");
  if (!templateAllowsConnection(tpl.key, f.connection)) throw new Error("station_template_connection");
  const d = tpl.defaults;
  const fields = connectionFields(f.connection);
  const modbus = fields.data_source === "loxone";
  const aicono = ocppToAicono(f.connection);
  return {
    tenant_id: ctx.tenantId,
    name: f.name.trim(),
    station_template: tpl.key,
    vendor: d.vendor, model: d.model,
    connector_count: d.connectorCount, connector_type: d.connectorType, charging_type: d.chargingType, max_power_kw: d.maxPowerKw, cable_attached: d.cableAttached,
    usage_type: f.usageType,
    ...fields,
    ...(modbus
      ? {
          ...(aicono
            // Modbus + OCPP an AICONO: die Station meldet sich mit ihrer Ladepunkt-ID an; das Passwort wird im Reiter „OCPP“ erzeugt.
            ? { ocpp_id: f.ocppId.trim(), auth_required: true, connection_protocol: "wss" }
            // Ohne OCPP an AICONO meldet sich die Station nicht selbst an: interne Kennung wie bei den übrigen Modbus-Ladepunkten.
            : { ocpp_id: `lox-${tpl.key.replace(/_/g, "-")}-${(ctx.now ?? Date.now()).toString(36)}`, auth_required: false }),
          location_id: ctx.miniserverLocationId,
          loxone_integration_id: f.integrationId,
          loxone_bindings: {},
        }
      : {
          ocpp_id: f.ocppId.trim(),
          // Das Passwort wird danach im Reiter „OCPP“ erzeugt und ist dort genau einmal sichtbar.
          auth_required: true, connection_protocol: "wss",
          location_id: f.locationId || null,
        }),
  };
}
