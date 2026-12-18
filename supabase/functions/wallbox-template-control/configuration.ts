/** Shared by the creation dialog and the provisioning endpoint. */
export function validateWallboxConfiguration(input: { charging_type?: unknown; connector_count?: unknown }): boolean {
  return (input.charging_type === undefined || input.charging_type === "AC" || input.charging_type === "DC")
    && (input.connector_count === undefined || (typeof input.connector_count === "number"
      && Number.isSafeInteger(input.connector_count) && input.connector_count >= 1));
}

const BINDING_KEYS = [
  "power_sensor_id", "energy_sensor_id",
  // power_kind: "charging" (Sensor misst die Ladeleistung) oder "grid" (Netzleistung einer Station mit Speicher)
  "power_kind", "vehicle_power_sensor_id", "vehicle_status_sensor_id",
  "charging_values", "connected_values", "heartbeat_ack_sensor_id",
];

/** Miniserver sensor ids of a Loxone-connected station: only known keys, short strings or null. */
export function validateLoxoneBindings(input: unknown): boolean {
  if (input === null || typeof input !== "object" || Array.isArray(input)) return false;
  return Object.entries(input as Record<string, unknown>).every(([key, value]) =>
    BINDING_KEYS.includes(key) &&
    (value === null || (typeof value === "string" && value.length > 0 && value.length <= 200)));
}
