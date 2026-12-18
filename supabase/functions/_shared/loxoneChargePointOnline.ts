import { heartbeatFeedbackSeenAt } from "./elmiAio.ts";
import { resolveLoxoneChargePointLive, resolveLoxoneSources, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";

export const ONLINE_STATE_RESAVE_MS = 4 * 60_000;

export function shouldSaveOnlineState(previous: boolean | null | undefined, next: boolean, lastSavedMs: number, nowMs: number): boolean {
  return previous !== next || !(nowMs - lastSavedMs < ONLINE_STATE_RESAVE_MS);
}

/**
 * Speichert je Loxone-Ladestation, ob sie laut derselben Regel wie die Anzeige online ist
 * (Heartbeat-Rückmeldung bzw. aktueller Miniserver-Stand). Die 5-Minuten-Statistik liest diesen Wert.
 * Läuft beim ohnehin stattfindenden Speichern des Miniserver-Stands – kein zusätzlicher Miniserver-Aufruf.
 */
export async function saveLoxoneChargePointOnline(
  supabase: any,
  locationIntegrationId: string,
  sensors: LoxoneSensorValue[],
  fetchedAt: string,
): Promise<number> {
  const { data: points, error } = await supabase
    .from("charge_points")
    .select("id, loxone_bindings, loxone_online, loxone_online_checked_at")
    .eq("data_source", "loxone")
    .eq("loxone_integration_id", locationIntegrationId);
  if (error) throw new Error(error.message);
  if (!points?.length) return 0;

  const { data: storages } = await supabase
    .from("energy_storages")
    .select("id, charge_point_id, setpoint_integration_id, heartbeat_mode, heartbeat_ack_seen_at, register_bindings, cp_power_unit")
    .in("charge_point_id", points.map((p: any) => p.id));
  const storageByPoint = new Map((storages ?? []).map((s: any) => [s.charge_point_id, s]));

  const now = Date.now();
  for (const point of points) {
    const storage = (storageByPoint.get(point.id) as any) ?? null;
    const source = resolveLoxoneSources(point.loxone_bindings, storage, locationIntegrationId);
    const previous = storage?.heartbeat_ack_seen_at ? Date.parse(storage.heartbeat_ack_seen_at) : null;
    const seen = source.heartbeatAckId ? heartbeatFeedbackSeenAt({
      mode: storage?.heartbeat_mode ?? "counter",
      ackValue: sensors.find((s) => s.id === source.heartbeatAckId)?.rawValue,
      readAtMs: Date.parse(fetchedAt), seenAtMs: previous, nowMs: now,
    }) : null;
    if (storage && seen !== null && seen !== previous) {
      const { error: ackError } = await supabase.from("energy_storages")
        .update({ heartbeat_ack_seen_at: new Date(seen).toISOString() }).eq("id", storage.id)
        .eq("setpoint_integration_id", locationIntegrationId);
      if (ackError) console.warn("[loxone-cp-online] feedback save failed:", ackError.message);
      else storage.heartbeat_ack_seen_at = new Date(seen).toISOString();
    }
    const live = resolveLoxoneChargePointLive({
      bindings: point.loxone_bindings,
      sensors,
      fetchedAt,
      storage: (storageByPoint.get(point.id) as any) ?? null,
      integrationId: locationIntegrationId,
      now,
    });
    // Nur bei Änderung oder nach 4 Minuten neu speichern: die Statistik verlangt einen Stand jünger als 10 Minuten.
    const lastAt = point.loxone_online_checked_at ? Date.parse(point.loxone_online_checked_at) : NaN;
    if (!shouldSaveOnlineState(point.loxone_online, live.online, lastAt, now)) continue;
    const { error: saveError } = await supabase
      .from("charge_points")
      .update({ loxone_online: live.online, loxone_online_checked_at: new Date(now).toISOString() })
      .eq("id", point.id);
    if (saveError) console.warn("[loxone-cp-online] save failed:", saveError.message);
  }
  return points.length;
}
