import { describe, expect, it } from "vitest";
import { connectionChangeErrors, connectionChangeNeeds, connectionChangePatch, connectionChangeSteps } from "../../../supabase/functions/_shared/stationConnectionChange";

const base = { template: "elmi_aio_360", currentOcppId: "ELMI-1", currentIntegrationId: "ms-1" } as const;

describe("Wechsel der Anbindung: Reihenfolge", () => {
  it("„Nur OCPP“ → mit Modbus: erst Profile löschen und bestätigen, dann umstellen", () => {
    for (const to of ["modbus_only", "modbus_ocpp_external", "modbus_ocpp_aicono"] as const) {
      const steps = connectionChangeSteps("ocpp_only", to);
      expect(steps.slice(0, 2)).toEqual(["clear_ocpp_profiles", "confirm_profiles_cleared"]);
      expect(steps.indexOf("switch")).toBeGreaterThan(steps.indexOf("confirm_profiles_cleared"));
    }
  });
  it("mit Modbus → „Nur OCPP“: erst Heartbeat stoppen, dann Sollwert 0, dann umstellen", () => {
    for (const from of ["modbus_only", "modbus_ocpp_external", "modbus_ocpp_aicono"] as const) {
      const steps = connectionChangeSteps(from, "ocpp_only");
      expect(steps.slice(0, 3)).toEqual(["stop_heartbeat", "send_zero_setpoint", "stop_station_control"]);
      expect(steps.indexOf("switch")).toBeGreaterThan(steps.indexOf("stop_station_control"));
      expect(steps).not.toContain("clear_ocpp_profiles");
    }
  });
  it("Modbus bleibt, OCPP an AICONO kommt dazu: umstellen, dann offene Modbus-Ladevorgänge schließen (kein doppelter Ladevorgang)", () => {
    expect(connectionChangeSteps("modbus_ocpp_external", "modbus_ocpp_aicono")).toEqual(["switch", "close_modbus_sessions"]);
    expect(connectionChangeSteps("modbus_only", "modbus_ocpp_aicono")).toEqual(["switch", "close_modbus_sessions"]);
  });
  it("OCPP an AICONO entfällt: nur ohne offenen OCPP-Ladevorgang", () => {
    expect(connectionChangeSteps("modbus_ocpp_aicono", "modbus_ocpp_external")).toEqual(["require_no_open_ocpp_session", "switch"]);
    expect(connectionChangeSteps("ocpp_only", "modbus_only")).toContain("require_no_open_ocpp_session");
  });
  it("kein OCPP ↔ fremdes Backend: nur umstellen; gleiche Anbindung: nichts", () => {
    expect(connectionChangeSteps("modbus_only", "modbus_ocpp_external")).toEqual(["switch"]);
    expect(connectionChangeSteps("modbus_only", "modbus_only")).toEqual([]);
  });
});

describe("Wechsel der Anbindung: Angaben", () => {
  it("OCPP an AICONO braucht eine echte Ladepunkt-ID, wenn bisher nur die interne Kennung da ist", () => {
    const i = { ...base, from: "modbus_ocpp_external" as const, to: "modbus_ocpp_aicono" as const, currentOcppId: "lox-elmi-1" };
    expect(connectionChangeNeeds(i).ocppId).toBe(true);
    expect(connectionChangeErrors(i)).toEqual(["ocpp_id_required"]);
    expect(connectionChangeErrors({ ...i, ocppId: "lox-x" })).toEqual(["ocpp_id_invalid"]);
    expect(connectionChangeErrors({ ...i, ocppId: "ELMI A" })).toEqual(["ocpp_id_invalid"]);
    expect(connectionChangeErrors({ ...i, ocppId: "ELMIA131" })).toEqual([]);
    expect(connectionChangePatch({ ...i, ocppId: "ELMIA131" })).toEqual({ data_source: "loxone", ocpp_link: "aicono", ocpp_id: "ELMIA131", auth_required: true, connection_protocol: "wss" });
  });
  it("mit Modbus braucht einen Miniserver", () => {
    const i = { ...base, from: "ocpp_only" as const, to: "modbus_ocpp_aicono" as const, currentIntegrationId: null };
    expect(connectionChangeErrors(i)).toEqual(["miniserver_required"]);
    expect(connectionChangePatch({ ...i, integrationId: "ms-2" })).toEqual({ data_source: "loxone", ocpp_link: "aicono", loxone_integration_id: "ms-2" });
  });
  it("eine vorhandene Ladepunkt-ID bleibt beim Wechsel erhalten", () => {
    expect(connectionChangePatch({ ...base, from: "modbus_ocpp_aicono", to: "ocpp_only" })).toEqual({ data_source: "ocpp", ocpp_link: "aicono" });
    expect(connectionChangePatch({ ...base, from: "ocpp_only", to: "modbus_ocpp_external" })).toEqual({ data_source: "loxone", ocpp_link: "external" });
  });
  it("Vorlage muss die Anbindung können; markierte und archivierte Einträge werden abgelehnt", () => {
    expect(connectionChangeErrors({ ...base, template: "ocpp_generic", from: "ocpp_only", to: "modbus_only" })).toEqual(["connection_not_allowed"]);
    expect(connectionChangeErrors({ ...base, template: null, from: "ocpp_only", to: "modbus_only" })).toContain("template_missing");
    expect(connectionChangeErrors({ ...base, from: "ocpp_only", to: "modbus_only", marked: true })).toContain("marked_entry");
    expect(connectionChangeErrors({ ...base, from: "ocpp_only", to: "modbus_only", archived: true })).toContain("archived");
  });
});
