/**
 * Ladestand (SOC) eines Speichers: eine Quelle, ein Höchstalter.
 *  - ELMI AiO: ausschließlich Register 1004 aus der Registertabelle (register_bindings.soc_pct),
 *    geschrieben von der Miniserver-Synchronisation.
 *  - Andere Speicher: automatische Erkennung, solange keine Zuordnung eingetragen ist.
 */
export const SOC_MAX_AGE_MS = 15 * 60_000;

export interface SocStorageRow {
  id: string;
  device_template?: string | null;
  soc_sensor_uuid?: string | null;
  power_meter_id?: string | null;
  setpoint_integration_id?: string | null;
  register_bindings?: Record<string, string | null | undefined> | null;
}

const lc = (v: string | null | undefined) => (v ? String(v).toLowerCase() : null);
const isElmi = (s: SocStorageRow) => s.device_template === "elmi_aio";

/** Fehlender oder zu alter SOC gilt als unbekannt (null): dann weder laden noch entladen. */
export function effectiveSocPct(pct: number | string | null | undefined, updatedAt: string | null | undefined, now: Date = new Date()): number | null {
  if (pct === null || pct === undefined || pct === "" || !updatedAt) return null;
  const value = Number(pct);
  const at = new Date(updatedAt).getTime();
  if (!Number.isFinite(value) || !Number.isFinite(at)) return null;
  return now.getTime() - at > SOC_MAX_AGE_MS ? null : value;
}

export type SocSyncPlan =
  | { mode: "skip" }
  /** Feste Quelle: weder Suche noch Ersatzquelle. */
  | { mode: "fixed"; uuid: string }
  /** Noch keine Zuordnung: automatische Erkennung erlaubt. */
  | { mode: "discover" };

/** Was die Miniserver-Synchronisation für einen Speicher tun darf. */
export function socSyncPlan(row: SocStorageRow, locationIntegrationId: string): SocSyncPlan {
  if (isElmi(row)) {
    const uuid = lc(row.register_bindings?.soc_pct);
    // Die Registerzuordnung gehört zu genau einem Miniserver; ohne Zuordnung bleibt der SOC unbekannt.
    if (!uuid || row.setpoint_integration_id !== locationIntegrationId) return { mode: "skip" };
    return { mode: "fixed", uuid };
  }
  const assigned = lc(row.soc_sensor_uuid);
  return assigned ? { mode: "fixed", uuid: assigned } : { mode: "discover" };
}

/**
 * Pläne aller Speicher eines Standorts. Hängt an diesem Miniserver eine ELMI, gehören dessen
 * batterieähnlich benannte Werte zu ihrer Registertabelle: andere Speicher ohne eingetragene
 * Zuordnung suchen dann nicht selbst (sonst landet z. B. ein Energiezähler als Ladestand).
 */
export function socSyncPlans<T extends SocStorageRow>(rows: T[], locationIntegrationId: string): Array<T & { plan: SocSyncPlan }> {
  const elmiHere = rows.some((r) => isElmi(r) && r.setpoint_integration_id === locationIntegrationId);
  return rows.map((r) => {
    const plan = socSyncPlan(r, locationIntegrationId);
    return { ...r, plan: plan.mode === "discover" && elmiHere ? { mode: "skip" as const } : plan };
  });
}

/**
 * Welcher Speicher einen vom Gateway als SOC gekennzeichneten Wert erhält.
 * Eine eingetragene Zuordnung wird nie überschrieben; ELMI-Speicher erhalten hier keinen SOC.
 * Die Ersatzsuche „Speicher ohne Zähler“ greift nur bei genau einem Speicher am Standort.
 */
export function resolveIngestSocStorage<T extends SocStorageRow>(
  storages: T[], meterId: string, uuid: string,
): { storage: T; assignUuid: boolean } | null {
  const sensor = lc(uuid);
  const candidates = storages.filter((s) => !isElmi(s));
  const byUuid = candidates.find((s) => lc(s.soc_sensor_uuid) === sensor);
  if (byUuid) return { storage: byUuid, assignUuid: false };
  const byMeter = candidates.find((s) => s.power_meter_id === meterId);
  if (byMeter) return byMeter.soc_sensor_uuid ? null : { storage: byMeter, assignUuid: true };
  if (storages.length !== 1) return null;
  const only = candidates[0];
  return only && !only.power_meter_id && !only.soc_sensor_uuid ? { storage: only, assignUuid: true } : null;
}
