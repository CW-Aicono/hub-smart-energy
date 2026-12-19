import { describe, expect, it } from "vitest";
import { buildRightsRows, grantBillingNotice, mergeModuleRights, type ModuleSource } from "@/lib/tenantModuleRights";

const src = (module_code: string, kind: ModuleSource["kind"], ref: string | null = null, ended_on: string | null = null, valid = true): ModuleSource =>
  ({ module_code, kind, ref, ended_on, valid });

describe("Modulliste aus der Rechteberechnung", () => {
  it("zeigt ein gebuchtes Modul auch ohne gespeicherte Zeile und trotz ausgeschaltetem Schalter", () => {
    const list = mergeModuleRights("t1", [{ id: "1", module_code: "alerts", is_enabled: false }], [
      { module_code: "alerts", is_enabled: true, valid_until: null },
      { module_code: "analytics_studio", is_enabled: true, valid_until: "2027-01-31" },
    ]);
    expect(list.find((m) => m.module_code === "alerts")).toMatchObject({ is_enabled: true, billed_legacy: false, id: "1" });
    expect(list.find((m) => m.module_code === "analytics_studio")).toMatchObject({ is_enabled: true, valid_until: "2027-01-31", billed_legacy: false });
  });
  it("ein eingeschalteter Schalter allein macht nichts sichtbar", () => {
    const list = mergeModuleRights("t1", [{ module_code: "tenant_electricity", is_enabled: true }], [{ module_code: "tenant_electricity", is_enabled: false, valid_until: null }]);
    expect(list[0]).toMatchObject({ is_enabled: false, billed_legacy: true });
  });
  it("bei einem Fehler der Rechteberechnung bleiben nur die Basismodule sichtbar", () => {
    const list = mergeModuleRights("t1", [{ module_code: "alerts", is_enabled: true }], null);
    expect(list.filter((m) => m.is_enabled).map((m) => m.module_code).sort()).toEqual(["dashboard", "documentation", "floor_plans", "locations"]);
  });
});

describe("Anzeige „Rechte aus Paketen“", () => {
  const modules = [{ code: "alerts", label: "Alarmregeln" }, { code: "tenant_electricity", label: "Mieterstrom" }, { code: "reporting", label: "Berichte" }, { code: "dashboard", label: "Dashboard" }];
  const flags = { tenant_electricity: "on_request", reporting: "hidden" };
  it("nennt je Modul die Quellen und kennzeichnet Einzelfreischaltungen für Module auf Anfrage oder versteckte Module als Beta / Pilot", () => {
    const rows = buildRightsRows(modules, [
      src("alerts", "package", "p1"), src("alerts", "grant"),
      src("tenant_electricity", "grant"), src("reporting", "grant"), src("dashboard", "base", "basis"),
    ], flags, true);
    const by = Object.fromEntries(rows.map((r) => [r.code, r]));
    expect(by.alerts).toMatchObject({ visible: true, grant: true, beta: false });
    expect(by.alerts.sources.map((s) => s.kind)).toEqual(["package", "grant"]);
    expect(by.tenant_electricity.beta).toBe(true);
    expect(by.reporting.beta).toBe(true);
    expect(by.dashboard).toMatchObject({ base: true, grant: false });
  });
  it("„gültig bis“ nur bei ausschließlich befristeter Deckung; abgelaufene Quellen machen nichts sichtbar", () => {
    const rows = buildRightsRows(modules, [
      src("alerts", "package", "p1", "2027-01-31"), src("alerts", "package", "p2", "2027-03-31"),
      src("tenant_electricity", "package", "p9", "2026-11-30", false),
      src("reporting", "package", "p1", "2027-01-31"), src("reporting", "grant"),
    ], {}, false);
    const by = Object.fromEntries(rows.map((r) => [r.code, r]));
    expect(by.alerts.validUntil).toBe("2027-03-31");
    expect(by.reporting.validUntil).toBeNull();
    expect(by.tenant_electricity).toMatchObject({ visible: false, validUntil: null });
    expect(by.tenant_electricity.expired).toHaveLength(1);
    expect(by.dashboard).toBeUndefined();
  });
  it("Hinweis zur Abrechnung nur bei Altverträgen", () => {
    expect(grantBillingNotice(true, true)).toBe("legacyOn");
    expect(grantBillingNotice(true, false)).toBe("legacyOff");
    expect(grantBillingNotice(false, true)).toBe("packageNote");
  });
});
