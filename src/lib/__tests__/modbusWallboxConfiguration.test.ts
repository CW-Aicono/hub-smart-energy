import { describe, expect, it } from "vitest";
import { validateWallboxConfiguration } from "../../../supabase/functions/wallbox-template-control/configuration";

describe("Modbus wallbox configuration", () => {
  it("accepts AC and DC systems and rejects unknown systems", () => {
    expect(validateWallboxConfiguration({ charging_type: "AC" })).toBe(true);
    expect(validateWallboxConfiguration({ charging_type: "DC" })).toBe(true);
    expect(validateWallboxConfiguration({ charging_type: "unknown" })).toBe(false);
  });
  it("accepts one, two and more physical connectors", () => {
    for (const connector_count of [1, 2, 3, 8]) {
      expect(validateWallboxConfiguration({ connector_count })).toBe(true);
    }
    for (const connector_count of [0, -1, 1.5, NaN, Infinity]) {
      expect(validateWallboxConfiguration({ connector_count })).toBe(false);
    }
  });
  it("keeps legacy callers without the new selections compatible", () => {
    expect(validateWallboxConfiguration({})).toBe(true);
  });
});