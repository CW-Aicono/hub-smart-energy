import { describe, it, expect } from "vitest";
import { CHARGE_POINT_TABS, chargePointConnection, visibleChargePointTabs } from "../chargePointConnection";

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
  it("ordnet die Datenquelle der Verbindungsart zu", () => {
    expect(chargePointConnection("loxone")).toBe("modbus");
    expect(chargePointConnection("ocpp")).toBe("ocpp");
  });
});
