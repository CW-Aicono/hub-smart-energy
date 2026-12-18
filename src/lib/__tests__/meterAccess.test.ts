import { describe, expect, it } from "vitest";
import { berlinToday, formatGrantDate, grantStatus, validateGrantRange } from "@/lib/meterAccess";

describe("Zähler-Freigaben: Zeitraum", () => {
  const today = "2026-11-20";

  it("unbefristete Freigabe (gültig bis leer) ist aktiv", () => {
    expect(grantStatus({ valid_from: null, valid_to: null }, today)).toBe("active");
    expect(grantStatus({ valid_from: "2026-11-15", valid_to: null }, today)).toBe("active");
  });

  it("Einzug 15.11.: vor dem Einzug noch nicht aktiv, ab dem Einzugstag aktiv", () => {
    expect(grantStatus({ valid_from: "2026-11-15", valid_to: null }, "2026-11-14")).toBe("upcoming");
    expect(grantStatus({ valid_from: "2026-11-15", valid_to: null }, "2026-11-15")).toBe("active");
  });

  it("der letzte Tag zählt mit, danach ist die Freigabe abgelaufen", () => {
    expect(grantStatus({ valid_from: "2026-01-01", valid_to: "2026-11-20" }, today)).toBe("active");
    expect(grantStatus({ valid_from: "2026-01-01", valid_to: "2026-11-19" }, today)).toBe("expired");
  });

  it("„gültig ab“ nach „gültig bis“ wird abgelehnt", () => {
    expect(validateGrantRange("2026-12-01", "2026-11-30")).toBe("meterAccess.rangeError");
    expect(validateGrantRange("2026-11-15", null)).toBeNull();
    expect(validateGrantRange(null, null)).toBeNull();
  });

  it("rechnet das heutige Datum in Europe/Berlin", () => {
    expect(berlinToday(new Date("2026-11-14T23:30:00Z"))).toBe("2026-11-15");
  });

  it("zeigt Daten im deutschen Format", () => {
    expect(formatGrantDate("2026-11-15")).toBe("15.11.2026");
    expect(formatGrantDate(null)).toBeNull();
  });
});
