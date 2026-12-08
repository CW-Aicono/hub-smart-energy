/**
 * Registerliste der ELMI All-in-One laut „Modbus TCP Protocol All in One v1.4“ (Kap. 5.3).
 * Nur Anzeige/Zuordnung im Energiemanagement: der Miniserver liest die Register,
 * AICONO ordnet je Register einen Miniserver-Wert zu (energy_storages.register_bindings[key]).
 * Die Schlüssel der bisherigen zehn Register bleiben unverändert.
 * Nicht enthalten: „Battery Cumulative Charged/Discharged Energy“ – die Anleitung nennt
 * dafür keine eindeutige Adresse (dort erneut 1080).
 */
export type ElmiRegisterGroup = "battery" | "inverter" | "status" | "grid" | "cpA" | "cpB";

export interface ElmiRegister {
  address: number;
  key: string;
  type: "U32" | "S32";
  scale: number;
  unit: string;
  group: ElmiRegisterGroup;
  /** Bedeutung der Zahlenwerte laut Anleitung. */
  values?: string;
}

const CP_STATUS = "0 Unknown · 1 Available · 2 Connected · 3 Charging · 4 Finishing · 5 Faulted · 6 Unavailable · 7 Reserved";

const chargePoint = (base: number, p: "a" | "b", group: ElmiRegisterGroup): ElmiRegister[] => [
  { address: base, key: `cp_${p}_voltage_v`, type: "U32", scale: 1, unit: "V", group },
  { address: base + 2, key: `cp_${p}_current_a`, type: "S32", scale: 1, unit: "A", group },
  { address: base + 4, key: `cp_${p}_ev_soc_pct`, type: "U32", scale: 1, unit: "%", group },
  { address: base + 6, key: `cp_${p}_power_w`, type: "S32", scale: 0.1, unit: "W", group },
  { address: base + 8, key: `cp_${p}_status`, type: "U32", scale: 1, unit: "", group, values: CP_STATUS },
  { address: base + 10, key: `cp_${p}_energy_wh`, type: "U32", scale: 1, unit: "Wh", group },
];

export const ELMI_READ_REGISTERS: ElmiRegister[] = [
  { address: 1000, key: "stack_voltage_v", type: "U32", scale: 0.1, unit: "V", group: "battery" },
  { address: 1002, key: "stack_current_a", type: "U32", scale: 0.01, unit: "A", group: "battery" },
  { address: 1004, key: "soc_pct", type: "U32", scale: 1, unit: "%", group: "battery" },
  { address: 1006, key: "soh_pct", type: "U32", scale: 1, unit: "%", group: "battery" },
  { address: 1008, key: "cell_voltage_min_v", type: "U32", scale: 0.1, unit: "V", group: "battery" },
  { address: 1010, key: "cell_voltage_max_v", type: "U32", scale: 0.1, unit: "V", group: "battery" },
  { address: 1012, key: "cell_voltage_avg_v", type: "U32", scale: 0.1, unit: "V", group: "battery" },
  { address: 1014, key: "battery_temp_min_c", type: "S32", scale: 1, unit: "°C", group: "battery" },
  { address: 1016, key: "battery_temp_max_c", type: "S32", scale: 1, unit: "°C", group: "battery" },
  { address: 1018, key: "battery_temp_avg_c", type: "S32", scale: 1, unit: "°C", group: "battery" },
  { address: 1020, key: "max_charge_current_a", type: "S32", scale: 0.01, unit: "A", group: "battery" },
  { address: 1022, key: "max_discharge_current_a", type: "S32", scale: 0.01, unit: "A", group: "battery" },
  { address: 1024, key: "inverter_power_w", type: "S32", scale: 0.1, unit: "W", group: "inverter" },
  { address: 1026, key: "inverter_reactive_var", type: "S32", scale: 0.1, unit: "VAR", group: "inverter" },
  { address: 1028, key: "inverter_apparent_va", type: "S32", scale: 0.1, unit: "VA", group: "inverter" },
  { address: 1030, key: "phase1_current_a", type: "U32", scale: 0.01, unit: "A", group: "inverter" },
  { address: 1032, key: "phase2_current_a", type: "U32", scale: 0.01, unit: "A", group: "inverter" },
  { address: 1034, key: "phase3_current_a", type: "U32", scale: 0.01, unit: "A", group: "inverter" },
  { address: 1036, key: "phase1_voltage_v", type: "U32", scale: 0.1, unit: "V", group: "inverter" },
  { address: 1038, key: "phase2_voltage_v", type: "U32", scale: 0.1, unit: "V", group: "inverter" },
  { address: 1040, key: "phase3_voltage_v", type: "U32", scale: 0.1, unit: "V", group: "inverter" },
  { address: 1042, key: "frequency_hz", type: "U32", scale: 0.001, unit: "Hz", group: "inverter" },
  { address: 1044, key: "inverter_state", type: "U32", scale: 1, unit: "", group: "status", values: "0 Standby · 1 Rectify · 2 Inverter · 3 Fault · 4 Offline" },
  { address: 1046, key: "battery_state", type: "U32", scale: 1, unit: "", group: "status", values: "0 Init · 1 Standby · 2 Charge · 3 Discharge · 4 Fault" },
  { address: 1048, key: "inverter_error", type: "U32", scale: 1, unit: "", group: "status" },
  { address: 1050, key: "battery_error", type: "U32", scale: 1, unit: "", group: "status" },
  { address: 1052, key: "heartbeat_ack", type: "U32", scale: 1, unit: "", group: "status" },
  { address: 1054, key: "stop_charging", type: "U32", scale: 1, unit: "", group: "status", values: "0 / 1" },
  { address: 1056, key: "stop_discharging", type: "U32", scale: 1, unit: "", group: "status", values: "0 / 1" },
  { address: 1064, key: "nominal_power_w", type: "U32", scale: 0.1, unit: "W", group: "status" },
  { address: 1070, key: "grid_import_w", type: "U32", scale: 0.1, unit: "W", group: "grid" },
  { address: 1072, key: "grid_export_w", type: "S32", scale: 0.1, unit: "W", group: "grid" },
  { address: 1074, key: "available_charge_w", type: "U32", scale: 0.1, unit: "W", group: "grid" },
  { address: 1076, key: "available_discharge_w", type: "U32", scale: 0.1, unit: "W", group: "grid" },
  { address: 1078, key: "setpoint_ack_w", type: "S32", scale: 0.1, unit: "W", group: "grid" },
  { address: 1080, key: "energy_import_wh", type: "U32", scale: 1, unit: "Wh", group: "grid" },
  { address: 1082, key: "energy_export_wh", type: "U32", scale: 1, unit: "Wh", group: "grid" },
  ...chargePoint(1300, "a", "cpA"),
  ...chargePoint(1350, "b", "cpB"),
];

/** Schreibregister laut Anleitung. 1202 (Blindleistung) wird von AICONO nicht beschrieben. */
export const ELMI_WRITE_REGISTERS = { set_power: 1200, set_reactive_power: 1202, heartbeat: 1204 } as const;

/** „U32 · ×0,1 · W“ für die Einrichtung des Modbus-Bausteins im Miniserver. */
export function elmiRegisterFormat(r: Pick<ElmiRegister, "type" | "scale" | "unit">): string {
  return [r.type, r.scale !== 1 ? `×${r.scale.toLocaleString("de-DE", { maximumFractionDigits: 3 })}` : "", r.unit].filter(Boolean).join(" · ");
}
