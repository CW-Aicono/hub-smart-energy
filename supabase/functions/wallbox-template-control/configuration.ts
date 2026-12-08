/** Shared by the creation dialog and the provisioning endpoint. */
export function validateWallboxConfiguration(input: { charging_type?: unknown; connector_count?: unknown }): boolean {
  return (input.charging_type === undefined || input.charging_type === "AC" || input.charging_type === "DC")
    && (input.connector_count === undefined || (typeof input.connector_count === "number"
      && Number.isSafeInteger(input.connector_count) && input.connector_count >= 1));
}