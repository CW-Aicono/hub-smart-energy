import { describe, it, expect } from "vitest";
import { CHARGE_POINT_TABS, chargePointConnection, usesStationEnergyManagement, visibleChargePointTabs } from "../chargePointConnection";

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
    expect(usesStationEnergyManagement({ data_source: "loxone", vendor: "ELMI", model: "AiO 360" })).toBe(true);
    expect(usesStationEnergyManagement({ data_source: "ocpp", vendor: "ELMI", model: "AiO 360" })).toBe(false);
    expect(usesStationEnergyManagement({ data_source: "loxone", vendor: "Mennekes", model: "Amedio" })).toBe(false);
    expect(usesStationEnergyManagement({ data_source: null, vendor: "ABB", model: "Terra" })).toBe(false);
  });
  it("ordnet die Datenquelle der Verbindungsart zu", () => {
    expect(chargePointConnection("loxone")).toBe("modbus");
    expect(chargePointConnection("ocpp")).toBe("ocpp");
  });
});
