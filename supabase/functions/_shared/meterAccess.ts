// Meter visibility for edge functions (v1.70.0).
// The database decides which meters a caller may read (can_read_meter /
// readable_meter_windows). Functions that work with the service key must not
// hand meter data to a user unchecked: they either read with the caller's own
// rights (meterDataClient) or filter what leaves the function
// (filterSensorsForCaller / withSensorEgressFilter).
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { isInternalCaller } from "./internalAuth.ts";
import { dropRestrictedMeters, keepReadableSensors, mayReturnTenantTotals, reportCreatorSeesAllMeters } from "./meterAccessRules.ts";

export { keepReadableSensors, mayReturnTenantTotals };

export type MeterAccessLevel = "all" | "tenant_admin" | "scoped" | "none";

/** Client that runs with the caller's own rights, so the meter rules of the database apply. */
export function callerClient(req: Request): SupabaseClient | null {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  return createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function meterAccessLevel(req: Request, client: SupabaseClient | null = callerClient(req)): Promise<MeterAccessLevel> {
  if (isInternalCaller(req)) return "all";
  if (!client) return "none";
  const { data, error } = await client.rpc("meter_access_level");
  if (error) return "none";
  return data === "all" || data === "tenant_admin" || data === "scoped" ? data : "none";
}

/**
 * Client for reading meter data on behalf of the caller. Server jobs and portal
 * admins keep the service client; everyone else reads with their own rights, so
 * restricted meters and time windows are enforced by the database.
 */
export async function meterDataClient(req: Request, svc: SupabaseClient): Promise<SupabaseClient> {
  if (isInternalCaller(req)) return svc;
  const client = callerClient(req);
  if (!client) throw new Error("Unauthorized");
  return (await meterAccessLevel(req, client)) === "all" ? svc : client;
}

/** Sensor ids (lower case) of one gateway connection that belong to meters the caller may read. */
export async function readableSensorIds(client: SupabaseClient, locationIntegrationId: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client
      .from("meters")
      .select("sensor_uuid")
      .eq("location_integration_id", locationIntegrationId)
      .not("sensor_uuid", "is", null)
      .range(from, from + 999);
    if (error) throw error;
    for (const m of data ?? []) ids.add(String((m as { sensor_uuid: string }).sensor_uuid).toLowerCase());
    if (!data || data.length < 1000) break;
  }
  return ids;
}

/**
 * Live sensor list of a gateway connection as the caller may see it:
 * portal admins and server jobs everything, tenant admins everything of a
 * connection they can see, all other users only sensors of readable meters.
 * `denied` is set when the caller cannot see the connection at all.
 */
export async function filterSensorsForCaller<T>(
  req: Request,
  locationIntegrationId: string,
  sensors: T[],
): Promise<{ sensors: T[]; changed: boolean; denied?: boolean }> {
  if (isInternalCaller(req)) return { sensors, changed: false };
  const client = callerClient(req);
  const level = await meterAccessLevel(req, client);
  if (level === "all") return { sensors, changed: false };
  if (!client || level === "none" || !locationIntegrationId) return { sensors: [], changed: true, denied: true };
  const { data: li } = await client.from("location_integrations").select("id").eq("id", locationIntegrationId).maybeSingle();
  if (!li) return { sensors: [], changed: true, denied: true };
  if (level === "tenant_admin") return { sensors, changed: false };
  return { sensors: keepReadableSensors(sensors, await readableSensorIds(client, locationIntegrationId)), changed: true };
}

/**
 * Wraps a gateway function so that every JSON answer with a `sensors` list is
 * filtered for the signed-in user. Callers that are not users (server jobs,
 * gateway devices with their own key) were authenticated by the function itself
 * and pass unchanged.
 */
export function withSensorEgressFilter(handler: (req: Request) => Response | Promise<Response>) {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST" || (req.headers.get("upgrade") ?? "").toLowerCase() === "websocket" || isInternalCaller(req)) {
      return handler(req);
    }
    let peek: Request;
    try { peek = req.clone(); } catch { return handler(req); }
    const res = await handler(req);
    if (res.status !== 200 || !(res.headers.get("content-type") ?? "").includes("application/json")) return res;
    let payload: Record<string, unknown>;
    try { payload = await res.clone().json(); } catch { return res; }
    if (!payload || !Array.isArray(payload.sensors)) return res;
    const client = callerClient(req);
    if (!client) return res;
    const { data: userData } = await client.auth.getUser();
    if (!userData?.user) return res;
    let liId = "";
    try {
      const body = await peek.json();
      liId = String(body?.locationIntegrationId ?? body?.location_integration_id ?? "");
    } catch { /* no JSON body */ }
    const filtered = await filterSensorsForCaller(req, liId, payload.sensors as unknown[]);
    if (!filtered.changed) return res;
    const headers = new Headers(res.headers);
    headers.delete("content-length");
    if (filtered.denied) {
      return new Response(JSON.stringify({ success: false, error: "Zugriff verweigert" }), { status: 403, headers });
    }
    const { typeGroups: _t, sensorsWithPfMrc: _p, ...rest } = payload;
    return new Response(
      JSON.stringify({ ...rest, sensors: filtered.sensors, ...("count" in rest ? { count: filtered.sensors.length } : {}) }),
      { status: res.status, headers },
    );
  };
}

/** True when the caller may read this meter (or when there is no meter to check). */
export async function callerMayReadMeter(req: Request, svc: SupabaseClient, meterId: string | null | undefined): Promise<boolean> {
  if (!meterId) return true;
  const client = await meterDataClient(req, svc);
  const { data } = await client.from("meters").select("id").eq("id", meterId).maybeSingle();
  return !!data;
}

/**
 * Meters a scheduled report may contain. A schedule runs without a signed-in
 * user, so the rights of its creator decide: tenant admins and portal admins
 * get every meter, all other creators (or an unknown creator) only meters
 * that are visible to everyone.
 */
export async function metersForReportCreator<T extends { id: string; visibility_mode?: string | null }>(
  svc: SupabaseClient,
  tenantId: string,
  createdBy: string | null | undefined,
  meters: T[],
): Promise<T[]> {
  if (createdBy) {
    const [{ data: roles }, { data: profile }] = await Promise.all([
      svc.from("user_roles").select("role").eq("user_id", createdBy),
      svc.from("profiles").select("tenant_id").eq("user_id", createdBy).maybeSingle(),
    ]);
    const names = (roles ?? []).map((r: { role: string }) => r.role);
    if (reportCreatorSeesAllMeters(names, (profile as { tenant_id?: string } | null)?.tenant_id, tenantId)) return meters;
  }
  return withoutRestrictedMeters(svc, meters);
}

/** Drops restricted meters and virtual meters that are built from a restricted meter. */
export async function withoutRestrictedMeters<T extends { id: string; visibility_mode?: string | null }>(
  svc: SupabaseClient,
  meters: T[],
): Promise<T[]> {
  if (meters.length === 0) return meters;
  const { data: sources } = await svc
    .from("virtual_meter_sources")
    .select("virtual_meter_id, source:meters!virtual_meter_sources_source_meter_id_fkey(visibility_mode)")
    .in("virtual_meter_id", meters.map((m) => m.id));
  return dropRestrictedMeters(
    meters,
    ((sources ?? []) as unknown as Array<{ virtual_meter_id: string; source: { visibility_mode?: string } | null }>).map((s) => ({
      virtual_meter_id: s.virtual_meter_id,
      source_visibility_mode: s.source?.visibility_mode ?? null,
    })),
  );
}
