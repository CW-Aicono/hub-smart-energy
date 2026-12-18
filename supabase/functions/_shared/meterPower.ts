// Shared helper: resolve the latest live power (kW) for a meter.
//
// Supports:
//   • capture_type='simulation' → reads simulation_meter_state.current_value
//                                   (interprets sim_unit; treats W as raw/1000)
//   • capture_type='virtual'    → walks virtual_meter_sources and sums with
//                                   per-source +/- operator. Sources may be:
//                                     - another meter (recursively resolved)
//                                     - a charge point      (latest OCPP power)
//                                     - a charge-point group (sum)
//                                     - all CPs of the virtual meter's location
//   • Loxone meters            → fresh exact-sensor Miniserver snapshot first
//   • everything else           → latest meter_power_readings_5min, falling
//                                   back to raw meter_power_readings within
//                                   the recent window.
//
// Returns kW (positive = consumption/import, negative = feed-in/export).
// Returns null when nothing recent is available (caller decides whether to
// treat that as "no data" or as 0).

// Use a loose type: the @supabase/supabase-js client across versions has the
// same query surface we rely on here. Avoids version-specific type friction.
// deno-lint-ignore no-explicit-any
type Admin = any;

import { sensorPowerKw, type LoxoneSensorValue } from "./loxoneChargePointLive.ts";

const RECENT_WINDOW_MIN = 5;
// Aggregation timestamps mark the beginning of a five-minute bucket. Allow
// bucket rounding plus delayed persistence; this does not extend live/OCPP TTLs.
const HISTORY_WINDOW_MIN = 12;

export type MeterPowerSource =
  | "snapshot" | "gateway_exact" | "gateway_related" | "history_5min" | "history_raw" | "simulation" | "virtual";

export interface MeterPowerReading {
  kw: number | null;
  source: MeterPowerSource | null;
  /** ISO time of the measurement; a history bucket marks the start of its five minutes. */
  measuredAt: string | null;
}

const NO_READING: MeterPowerReading = { kw: null, source: null, measuredAt: null };

type BridgePowerSample = {
  uuid: string;
  value: number;
  received_at: string;
};

function getLoxoneUuidFamilyPrefix(uuid: string | null | undefined): string | null {
  if (!uuid) return null;
  const parts = uuid.toLowerCase().split("-");
  return parts.length >= 3 ? `${parts[0]}-${parts[1]}-` : null;
}

function isPlausiblePowerKw(value: number): boolean {
  return Number.isFinite(value) && Math.abs(value) <= 500;
}

function pickBridgePowerSample(
  rows: BridgePowerSample[],
  exactUuid: string | null | undefined,
): BridgePowerSample | null {
  const normalizedExact = exactUuid?.toLowerCase() ?? null;
  const sorted = [...rows].sort((a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime());
  const exact = sorted.find(
    (row) => row.uuid.toLowerCase() === normalizedExact && isPlausiblePowerKw(Number(row.value)),
  );
  if (exact) return exact;
  return sorted.find((row) => isPlausiblePowerKw(Number(row.value))) ?? null;
}

async function readCpLivePowerKw(
  admin: Admin,
  chargePointIds: string[],
): Promise<Record<string, number>> {
  if (chargePointIds.length === 0) return {};
  const since = new Date(Date.now() - RECENT_WINDOW_MIN * 60_000).toISOString();
  const { data } = await admin
    .from("ocpp_meter_samples")
    .select("charge_point_id, measurand, unit, value, sampled_at")
    .in("charge_point_id", chargePointIds)
    .in("measurand", ["Power.Active.Import", "Power.Active.Export"])
    .gte("sampled_at", since)
    .order("sampled_at", { ascending: false });
  const seen = new Map<string, { imp?: number; exp?: number }>();
  (data ?? []).forEach((row: any) => {
    const entry = seen.get(row.charge_point_id) ?? {};
    const kw = row.unit === "kW" ? Number(row.value) : Number(row.value) / 1000;
    if (row.measurand === "Power.Active.Import" && entry.imp === undefined) entry.imp = kw;
    if (row.measurand === "Power.Active.Export" && entry.exp === undefined) entry.exp = kw;
    seen.set(row.charge_point_id, entry);
  });
  const out: Record<string, number> = {};
  for (const id of chargePointIds) {
    const v = seen.get(id);
    out[id] = (v?.imp ?? 0) - (v?.exp ?? 0);
  }
  return out;
}

async function readSimulationKw(
  admin: Admin,
  meterId: string,
  simUnit: string | null,
): Promise<number> {
  const { data: sim } = await admin
    .from("simulation_meter_state")
    .select("current_value")
    .eq("meter_id", meterId)
    .maybeSingle();
  if (!sim) return 0;
  const raw = Number(sim.current_value);
  const unit = String(simUnit ?? "kW").toLowerCase();
  return unit === "w" ? raw / 1000 : raw;
}

async function readPlainMeterKw(
  admin: Admin,
  meterId: string,
  sensorUuid: string | null,
  tenantId: string | null,
  integrationId: string | null,
): Promise<MeterPowerReading> {
  const cutoff = new Date(Date.now() - RECENT_WINDOW_MIN * 60_000).toISOString();

  // Read the already fetched Miniserver state, not the history bucket or another
  // UUID in its family. Never use formatted display values or energy counters.
  if (sensorUuid && tenantId && integrationId) {
    const { data: snapshot } = await admin
      .from("gateway_sensor_snapshots")
      .select("sensors, fetched_at")
      .eq("location_integration_id", integrationId)
      .eq("tenant_id", tenantId)
      .eq("source", "loxone-api")
      .eq("status", "fresh")
      .gte("fetched_at", cutoff)
      .maybeSingle();
    const sensor = Array.isArray(snapshot?.sensors)
      ? (snapshot.sensors as LoxoneSensorValue[]).find((s) => s.id?.toLowerCase() === sensorUuid.toLowerCase())
      : undefined;
    const kw = sensor?.status === "online" ? sensorPowerKw(sensor) : null;
    if (kw !== null && Number.isFinite(kw)) return { kw, source: "snapshot", measuredAt: snapshot.fetched_at ?? null };
  }

  // Prefer gateway raw samples. Loxone exposes related State-UUIDs for live power,
  // energy counters, and reset/max values. Older meter mappings may point at the
  // base/counter UUID while live power arrives on a neighbouring State-UUID.
  // We therefore try exact UUID first, then plausible samples from the same
  // Loxone UUID family and drop counter-like implausible values.
  if (sensorUuid) {
    const familyPrefix = getLoxoneUuidFamilyPrefix(sensorUuid);
    let bridgeRows: BridgePowerSample[] = [];
    if (familyPrefix) {
      let query = admin
        .from("bridge_raw_samples")
        .select("uuid, value, received_at")
        .ilike("uuid", `${familyPrefix}%`)
        .gte("received_at", cutoff)
        .order("received_at", { ascending: false })
        .limit(120);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data } = await query;
      bridgeRows = (data ?? []) as BridgePowerSample[];
    }
    if (bridgeRows.length === 0) {
      let query = admin
        .from("bridge_raw_samples")
        .select("uuid, value, received_at")
        .eq("uuid", sensorUuid.toLowerCase())
        .gte("received_at", cutoff)
        .order("received_at", { ascending: false })
        .limit(20);
      if (tenantId) query = query.eq("tenant_id", tenantId);
      const { data } = await query;
      bridgeRows = (data ?? []) as BridgePowerSample[];
    }
    const bridge = pickBridgePowerSample(bridgeRows, sensorUuid);
    if (bridge) {
      const exact = bridge.uuid.toLowerCase() === sensorUuid.toLowerCase();
      return { kw: Number(bridge.value), source: exact ? "gateway_exact" : "gateway_related", measuredAt: bridge.received_at };
    }
  }

  const historyCutoff = new Date(Date.now() - HISTORY_WINDOW_MIN * 60_000).toISOString();
  const { data: agg } = await admin
    .from("meter_power_readings_5min")
    .select("power_avg, bucket")
    .eq("meter_id", meterId)
    .gte("bucket", historyCutoff)
    .order("bucket", { ascending: false })
    .limit(1);
  if (agg && agg.length > 0) return { kw: Number(agg[0].power_avg), source: "history_5min", measuredAt: agg[0].bucket ?? null };
  const { data: raw } = await admin
    .from("meter_power_readings")
    .select("power_value, recorded_at")
    .eq("meter_id", meterId)
    .gte("recorded_at", historyCutoff)
    .order("recorded_at", { ascending: false })
    .limit(1);
  return raw && raw.length > 0
    ? { kw: Number(raw[0].power_value), source: "history_raw", measuredAt: raw[0].recorded_at ?? null }
    : NO_READING;
}

/** Thin wrapper kept for existing callers: the kW value of resolveMeterPower. */
export async function fetchLatestMeterPowerKw(
  admin: Admin,
  meterId: string,
  visited: Set<string> = new Set(),
): Promise<number | null> {
  return (await resolveMeterPower(admin, meterId, visited)).kw;
}

/**
 * One resolver for control and control history: value, where it came from and when it
 * was measured. Source and time are only known for directly measured meters.
 */
export async function resolveMeterPower(
  admin: Admin,
  meterId: string,
  visited: Set<string> = new Set(),
): Promise<MeterPowerReading> {
  if (visited.has(meterId)) return { kw: 0, source: "virtual", measuredAt: null }; // cycle guard
  visited.add(meterId);

  const { data: meter } = await admin
    .from("meters")
    .select("id, capture_type, sim_unit, location_id, sensor_uuid, tenant_id, location_integration_id")
    .eq("id", meterId)
    .maybeSingle();
  if (!meter) return NO_READING;

  if (meter.capture_type === "simulation") {
    return { kw: await readSimulationKw(admin, meterId, meter.sim_unit as string | null), source: "simulation", measuredAt: null };
  }

  if (meter.capture_type === "virtual") {
    const { data: sources } = await admin
      .from("virtual_meter_sources")
      .select(
        "operator, source_meter_id, source_charge_point_id, source_charge_point_group_id, source_all_charge_points, sort_order",
      )
      .eq("virtual_meter_id", meterId)
      .order("sort_order");
    if (!sources || sources.length === 0) return NO_READING;

    // Collect CP ids we need to resolve in one shot
    const cpIds = new Set<string>();
    const groupIds = new Set<string>();
    let needAllCps = false;
    sources.forEach((s: any) => {
      if (s.source_charge_point_id) cpIds.add(s.source_charge_point_id);
      else if (s.source_charge_point_group_id) groupIds.add(s.source_charge_point_group_id);
      else if (s.source_all_charge_points) needAllCps = true;
    });

    // Expand groups / all-cps to concrete CP ids using charge_points table
    let cpRows: Array<{ id: string; group_id: string | null; location_id: string | null }> = [];
    if (groupIds.size > 0 || needAllCps) {
      const { data } = await admin
        .from("charge_points")
        .select("id, group_id, location_id");
      cpRows = (data ?? []) as any;
      cpRows.forEach((cp) => {
        if (cp.group_id && groupIds.has(cp.group_id)) cpIds.add(cp.id);
        if (needAllCps && cp.location_id === meter.location_id) cpIds.add(cp.id);
      });
    }

    const cpLive = await readCpLivePowerKw(admin, Array.from(cpIds));

    let total = 0;
    let anyResolved = false;
    for (const s of sources as any[]) {
      let v: number | null = null;
      if (s.source_meter_id) {
        v = (await resolveMeterPower(admin, s.source_meter_id, visited)).kw;
      } else if (s.source_charge_point_id) {
        v = cpLive[s.source_charge_point_id] ?? 0;
      } else if (s.source_charge_point_group_id) {
        v = cpRows
          .filter((cp) => cp.group_id === s.source_charge_point_group_id)
          .reduce((sum, cp) => sum + (cpLive[cp.id] ?? 0), 0);
      } else if (s.source_all_charge_points) {
        v = cpRows
          .filter((cp) => cp.location_id === meter.location_id)
          .reduce((sum, cp) => sum + (cpLive[cp.id] ?? 0), 0);
      }
      if (v === null) continue;
      anyResolved = true;
      total += s.operator === "-" ? -v : v;
    }
    return anyResolved ? { kw: total, source: "virtual", measuredAt: null } : NO_READING;
  }

  return readPlainMeterKw(admin, meterId, meter.sensor_uuid as string | null, meter.tenant_id as string | null, meter.location_integration_id as string | null);
}
