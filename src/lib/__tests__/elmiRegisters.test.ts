import { describe, it, expect } from "vitest";
import { ELMI_READ_REGISTERS, ELMI_REMOVED_REGISTER_KEYS, ELMI_WRITE_REGISTERS, elmiRegisterFormat } from "../elmiRegisters";

const at = (address: number) => ELMI_READ_REGISTERS.find((r) => r.address === address);

describe("ELMI-Registerliste (Protokoll v1.4)", () => {
  it("enthält jede Adresse und jeden Schlüssel nur einmal", () => {
    expect(new Set(ELMI_READ_REGISTERS.map((r) => r.address)).size).toBe(ELMI_READ_REGISTERS.length);
    expect(new Set(ELMI_READ_REGISTERS.map((r) => r.key)).size).toBe(ELMI_READ_REGISTERS.length);
  });
  it("behält die Schlüssel bereits zugeordneter Register", () => {
    expect(at(1074)?.key).toBe("available_charge_w");
    expect(at(1076)?.key).toBe("available_discharge_w");
    expect(at(1078)?.key).toBe("setpoint_ack_w");
    expect(at(1310)?.key).toBe("cp_a_energy_wh");
    expect(at(1360)?.key).toBe("cp_b_energy_wh");
  });
  it("führt Ladestand, Heartbeat-Rückmeldung und Ladepunkt-Status wie in der Anleitung", () => {
    expect(at(1004)).toMatchObject({ key: "soc_pct", scale: 1, unit: "%" });
    expect(at(1052)?.key).toBe("heartbeat_ack");
    expect(at(1308)?.key).toBe("cp_a_status");
    expect(at(1358)?.key).toBe("cp_b_status");
    expect(at(1306)).toMatchObject({ type: "S32", scale: 0.1, unit: "W" });
  });
  it("führt die entfernten Register nicht mehr", () => {
    for (const address of [1002, 1048, 1050, 1054, 1056, 1064, 1080, 1082]) expect(at(address)).toBeUndefined();
    expect(Object.values(ELMI_WRITE_REGISTERS)).toEqual([1200, 1204]);
    const keys = ELMI_READ_REGISTERS.map((r) => r.key);
    for (const key of ELMI_REMOVED_REGISTER_KEYS) expect(keys).not.toContain(key);
  });
  it("zeigt Typ, Skalierung und Einheit", () => {
    expect(elmiRegisterFormat(at(1070)!)).toBe("U32 · ×0,1 · W");
    expect(elmiRegisterFormat(at(1004)!)).toBe("U32 · %");
  });
});
