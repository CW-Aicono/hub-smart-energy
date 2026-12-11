import { describe, expect, it } from "vitest";
import {
  connectionFields, energyViewOf, isElmiTemplate, STATION_CONNECTIONS, STATION_TEMPLATES, stationConnectionOf, stationTemplateOf, templateAllowsConnection,
} from "../../../supabase/functions/_shared/stationTemplates";
import { isOcppControlled } from "../../../supabase/functions/_shared/chargePointControl";
import { isElmiChargePoint, stationEnergySections, usesStationEnergyManagement, visibleChargePointTabs } from "../chargePointConnection";
import { CONNECTION_AVAILABLE, newStationRow, STATION_FORM_EMPTY, stationFormErrors } from "../stationTemplates";

const ELMI = STATION_TEMPLATES.find((t) => t.key === "elmi_aio_360")!;
const cp = (connection: (typeof STATION_CONNECTIONS)[number], station_template: string | null = "elmi_aio_360") => ({ ...connectionFields(connection), station_template });

describe("Vorlage ELMI – vier Anbindungen", () => {
  it("kann alle vier Anbindungen; Standard-Wallbox (OCPP) nur „Nur OCPP“", () => {
    expect(ELMI.connections).toEqual(STATION_CONNECTIONS);
    expect(STATION_TEMPLATES.find((t) => t.key === "ocpp_generic")!.connections).toEqual(["ocpp_only"]);
    expect(templateAllowsConnection("ocpp_generic", "modbus_only")).toBe(false);
    expect(templateAllowsConnection("unbekannt", "ocpp_only")).toBe(false);
  });
  it("Anbindung ↔ Felder am Ladepunkt sind umkehrbar", () => {
    for (const c of STATION_CONNECTIONS) expect(stationConnectionOf(connectionFields(c))).toBe(c);
  });
  it("mit Modbus: Energiemanagement der Station, mit und ohne Akku die richtigen Abschnitte", () => {
    for (const c of ["modbus_only", "modbus_ocpp_aicono", "modbus_ocpp_external"] as const) {
      expect(energyViewOf(cp(c))).toBe("station");
      expect(usesStationEnergyManagement(cp(c))).toBe(true);
      // Regelung bleibt bei Modbus: kein OCPP-Regler sendet an die Station.
      expect(isOcppControlled(cp(c))).toBe(false);
    }
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: true })).toContain("storage");
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: false })).not.toContain("storage");
    expect(stationEnergySections({ dataSource: "loxone", hasBattery: false })).toContain("pv");
  });
  it("„Nur OCPP“ zeigt nur die Leistungsbegrenzung, kein Energiemanagement der Station", () => {
    expect(energyViewOf(cp("ocpp_only"))).toBe("ocpp_limit");
    expect(usesStationEnergyManagement(cp("ocpp_only"))).toBe(false);
  });
  it("sichtbare Reiter je Anbindung", () => {
    expect(visibleChargePointTabs("loxone", "none")).not.toContain("ocpp-log");
    expect(visibleChargePointTabs("loxone", "external")).toContain("ocpp-log");
    expect(visibleChargePointTabs("loxone", "external")).not.toContain("access");
    expect(visibleChargePointTabs("loxone", "aicono")).toContain("eichrecht");
    expect(visibleChargePointTabs("ocpp", "aicono")).toContain("access");
  });
});

describe("Erkennung an der Vorlage, nicht am Namen", () => {
  it("Station mit Vorlage ELMI und beliebigem Namen gilt als ELMI", () => {
    expect(isElmiChargePoint({ station_template: "elmi_aio_360", vendor: "Irgendwer", model: "X", name: "Hof" } as any)).toBe(true);
    expect(isElmiTemplate({ station_template: "elmi_aio_360" })).toBe(true);
  });
  it("Wallbox mit „ELMI“ im Namen, aber anderer Vorlage, nicht", () => {
    const wallbox = { station_template: "ocpp_generic", vendor: "ELMI Power", model: "All-in-One 360", name: "ELMI", data_source: "ocpp" } as any;
    expect(isElmiChargePoint(wallbox)).toBe(false);
    expect(energyViewOf(wallbox)).toBe("ocpp_cards");
    expect(usesStationEnergyManagement({ ...wallbox, data_source: "loxone", station_template: "modbus_generic" })).toBe(false);
  });
  it("Standard-Wallbox zeigt die bisherigen OCPP-Karten; nicht eingestufte Einträge ebenso", () => {
    expect(energyViewOf(cp("ocpp_only", "ocpp_generic"))).toBe("ocpp_cards");
    expect(energyViewOf(cp("ocpp_only", null))).toBe("ocpp_cards");
    expect(stationTemplateOf({ station_template: null })).toBeNull();
  });
  it("markierter Eintrag bleibt auch nach Teil C für OCPP-Regler gesperrt", () => {
    expect(isOcppControlled({ data_source: "ocpp", controlled_by_charge_point_id: "x", station_template: null } as any)).toBe(false);
    expect(isOcppControlled({ data_source: "ocpp", controlled_by_charge_point_id: "x", station_template: "elmi_aio_360" } as any)).toBe(false);
  });
});

describe("Ladepunkt anlegen", () => {
  const ctx = { tenantId: "t1", miniserverLocationId: "loc-ms", now: 1_000_000 };
  it("Modbus + OCPP an fremdes Backend: Stecker, Anschlüsse und Leistung aus der Vorlage, Standort vom Miniserver", () => {
    const row = newStationRow(ELMI, { ...STATION_FORM_EMPTY, name: " ELMI Hof ", integrationId: "ms-1", usageType: "public" }, ctx);
    expect(row).toMatchObject({
      tenant_id: "t1", name: "ELMI Hof", station_template: "elmi_aio_360", data_source: "loxone", ocpp_link: "external",
      connector_count: 2, connector_type: "CCS", charging_type: "DC", max_power_kw: 360, usage_type: "public",
      location_id: "loc-ms", loxone_integration_id: "ms-1", auth_required: false,
    });
    expect(row.ocpp_id).toMatch(/^lox-elmi-aio-360-/);
  });
  it("Nur Modbus und Nur OCPP setzen die passenden Felder", () => {
    expect(newStationRow(ELMI, { ...STATION_FORM_EMPTY, connection: "modbus_only", name: "A", integrationId: "ms-1" }, ctx)).toMatchObject({ data_source: "loxone", ocpp_link: "none" });
    const ocpp = newStationRow(ELMI, { ...STATION_FORM_EMPTY, connection: "ocpp_only", name: "B", ocppId: " ELMIA1 ", locationId: "loc-1" }, ctx);
    expect(ocpp).toMatchObject({ data_source: "ocpp", ocpp_link: "aicono", ocpp_id: "ELMIA1", auth_required: true, location_id: "loc-1" });
    expect(ocpp).not.toHaveProperty("loxone_integration_id");
    // Das Passwort entsteht erst im Reiter „OCPP“.
    expect(ocpp).not.toHaveProperty("ocpp_password");
  });
  it("Pflichtangaben je Anbindung", () => {
    expect(stationFormErrors({ ...STATION_FORM_EMPTY })).toEqual(["name_required", "miniserver_required"]);
    expect(stationFormErrors({ ...STATION_FORM_EMPTY, connection: "ocpp_only", name: "A" })).toEqual(["ocpp_id_required"]);
    expect(stationFormErrors({ ...STATION_FORM_EMPTY, connection: "ocpp_only", name: "A", ocppId: "a b" })).toEqual(["ocpp_id_invalid"]);
    expect(stationFormErrors({ ...STATION_FORM_EMPTY, name: "A", integrationId: "ms" })).toEqual([]);
  });
  it("„Modbus + OCPP an AICONO“ ist anlegbar und braucht Miniserver und Ladepunkt-ID; eine Vorlage ohne diese Anbindung wird abgelehnt", () => {
    expect(Object.values(CONNECTION_AVAILABLE).every(Boolean)).toBe(true);
    const both = { ...STATION_FORM_EMPTY, connection: "modbus_ocpp_aicono" as const, name: "A" };
    expect(stationFormErrors(both)).toEqual(["miniserver_required", "ocpp_id_required"]);
    expect(stationFormErrors({ ...both, integrationId: "ms", ocppId: "lox-1" })).toEqual(["ocpp_id_invalid"]);
    expect(stationFormErrors({ ...both, integrationId: "ms", ocppId: "ELMIA131" })).toEqual([]);
    const row = newStationRow(ELMI, { ...both, integrationId: "ms", ocppId: " ELMIA131 " }, ctx);
    expect(row).toMatchObject({ data_source: "loxone", ocpp_link: "aicono", ocpp_id: "ELMIA131", auth_required: true, connection_protocol: "wss", loxone_integration_id: "ms", station_template: "elmi_aio_360" });
    const generic = { ...STATION_TEMPLATES.find((t) => t.key === "ocpp_generic")!, defaults: ELMI.defaults };
    expect(() => newStationRow(generic, { ...STATION_FORM_EMPTY, name: "A", integrationId: "ms" }, ctx)).toThrow(/station_template_connection/);
  });
});
