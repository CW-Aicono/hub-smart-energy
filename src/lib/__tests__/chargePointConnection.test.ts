import { describe, it, expect } from "vitest";
import { CHARGE_POINT_TABS, chargePointConnection, ocppLinkOf, sessionsFromModbus, stationConnection, usesStationEnergyManagement, visibleChargePointTabs } from "../chargePointConnection";
import { isOcppControlled } from "../../../supabase/functions/_shared/chargePointControl";

describe("Reiter je Verbindungsart", () => {
  it("zeigt bei OCPP-Ladepunkten alle Reiter", () => {
    expect(visibleChargePointTabs("ocpp")).toEqual([...CHARGE_POINT_TABS]);
    expect(visibleChargePointTabs(null)).toEqual([...CHARGE_POINT_TABS]);
  });
  it("blendet bei Modbus-Ladepunkten OCPP-Log, Wartung, Eichrecht und Zugangssteuerung aus", () => {
    const tabs = visibleChargePointTabs("loxone");
    for (const hidden of ["ocpp-log", "maintenance", "eichrecht", "access"]) expect(tabs).not.toContain(hidden);
    expect(tabs).toEqual(["overview", "sessions", "details", "energy", "utilization"]);
  });
  it("ersetzt die vier OCPP-Energiekarten nur bei einer ELMI über Modbus", () => {
    expect(usesStationEnergyManagement({ data_source: "loxone", station_template: "elmi_aio_360" })).toBe(true);
    expect(usesStationEnergyManagement({ data_source: "ocpp", station_template: "elmi_aio_360" })).toBe(false);
    expect(usesStationEnergyManagement({ data_source: "loxone", station_template: "modbus_generic" })).toBe(false);
    expect(usesStationEnergyManagement({ data_source: null, station_template: "ocpp_generic" })).toBe(false);
  });
  it("ordnet die Datenquelle der Verbindungsart zu", () => {
    expect(chargePointConnection("loxone")).toBe("modbus");
    expect(chargePointConnection("ocpp")).toBe("ocpp");
  });
});

describe("Vier Anbindungen einer Station", () => {
  const modbusOnly = { data_source: "loxone", ocpp_link: "none" };
  const modbusAicono = { data_source: "loxone", ocpp_link: "aicono" };
  const modbusExternal = { data_source: "loxone", ocpp_link: "external" };
  const ocppOnly = { data_source: "ocpp", ocpp_link: "aicono" };

  it("ordnet Regelung und OCPP-Verbindung den vier Anbindungen zu", () => {
    expect(stationConnection(modbusOnly)).toBe("modbus_only");
    expect(stationConnection(modbusAicono)).toBe("modbus_ocpp_aicono");
    expect(stationConnection(modbusExternal)).toBe("modbus_ocpp_external");
    expect(stationConnection(ocppOnly)).toBe("ocpp_only");
  });
  it("ohne Modbus-Regelung ist die Verbindung immer OCPP an AICONO, auch bei fehlendem oder falschem Wert", () => {
    expect(ocppLinkOf({ data_source: "ocpp", ocpp_link: "external" })).toBe("aicono");
    expect(ocppLinkOf({ data_source: null })).toBe("aicono");
    expect(ocppLinkOf({ data_source: "loxone" })).toBe("none");
  });
  it("OCPP-Reiter nur mit OCPP an AICONO", () => {
    expect(visibleChargePointTabs("loxone", "aicono")).toEqual([...CHARGE_POINT_TABS]);
    expect(visibleChargePointTabs("loxone", "external")).not.toContain("access");
    expect(visibleChargePointTabs("loxone", "none")).not.toContain("access");
    expect(visibleChargePointTabs("ocpp", "aicono")).toEqual([...CHARGE_POINT_TABS]);
  });
  it("Ladevorgänge aus Modbus nur ohne OCPP an AICONO", () => {
    expect(sessionsFromModbus(modbusOnly)).toBe(true);
    expect(sessionsFromModbus(modbusExternal)).toBe(true);
    expect(sessionsFromModbus(modbusAicono)).toBe(false);
    expect(sessionsFromModbus(ocppOnly)).toBe(false);
  });
  it("die Regelung bleibt bei Modbus: OCPP-Regler senden in keiner der drei Modbus-Anbindungen", () => {
    for (const cp of [modbusOnly, modbusAicono, modbusExternal]) expect(isOcppControlled(cp)).toBe(false);
    expect(isOcppControlled(ocppOnly)).toBe(true);
  });
  it("ein markierter Eintrag bleibt auch nach Teil B gesperrt", () => {
    expect(isOcppControlled({ ...ocppOnly, controlled_by_charge_point_id: "x" })).toBe(false);
  });
});

describe("Ein Schreiber je Wert: Quelle des Zustands", () => {
  it("Modbus + OCPP an AICONO: OCPP, solange verbunden; sonst ersatzweise Modbus", async () => {
    const { connectorStateSource } = await import("../chargePointConnection");
    const both = { data_source: "loxone", ocpp_link: "aicono" };
    expect(connectorStateSource(both, true)).toBe("ocpp");
    expect(connectorStateSource(both, false)).toBe("modbus");
  });
  it("ohne OCPP an AICONO immer Modbus, reine OCPP-Ladepunkte immer OCPP", async () => {
    const { connectorStateSource } = await import("../chargePointConnection");
    expect(connectorStateSource({ data_source: "loxone", ocpp_link: "external" }, true)).toBe("modbus");
    expect(connectorStateSource({ data_source: "loxone", ocpp_link: "none" }, true)).toBe("modbus");
    expect(connectorStateSource({ data_source: "ocpp", ocpp_link: "aicono" }, false)).toBe("ocpp");
  });
});
