import { z } from "https://esm.sh/zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCaller, canAccessTenant, serviceClient, jsonResponse } from "../_shared/authz.ts";
import { backfillSetpointAck, fetchStorageDiagnostics } from "../_shared/storageControlLog.ts";

/**
 * Regelverlauf eines Speichers lesen (Anzeige und CSV-Export).
 * Der Tenant wird nie vom Aufrufer übernommen: er ergibt sich aus dem Speicher,
 * und der Zugriff darauf wird gegen die Sitzung geprüft.
 */
const Body = z.object({
  storageId: z.string().uuid(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  limit: z.number().int().min(1).max(5000).optional(),
});

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = serviceClient();
    const caller = await resolveCaller(req, svc);
    if (!caller) return jsonResponse({ error: "Unauthorized" }, 401, cors);

    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: parsed.error.flatten().fieldErrors }, 400, cors);
    const body = parsed.data;

    const { data: s } = await svc
      .from("energy_storages")
      .select("id, tenant_id, setpoint_integration_id, register_bindings")
      .eq("id", body.storageId)
      .maybeSingle();
    if (!s || !(await canAccessTenant(svc, caller, s.tenant_id))) return jsonResponse({ error: "Forbidden" }, 403, cors);

    // Rückmeldung 1078 des jüngsten Eintrags nachtragen, falls inzwischen eindeutig.
    await backfillSetpointAck(svc, s.id, await fetchStorageDiagnostics(svc, s));

    let q = svc.from("storage_control_log")
      .select("*")
      .eq("storage_id", s.id)
      .eq("tenant_id", s.tenant_id)
      .order("created_at", { ascending: false })
      .limit(body.limit ?? 50);
    if (body.from) q = q.gte("created_at", body.from);
    if (body.to) q = q.lte("created_at", body.to);
    const { data, error } = await q;
    if (error) throw error;
    return jsonResponse({ entries: data ?? [] }, 200, cors);
  } catch (e) {
    console.error("[storage-control-log]", (e as Error).message);
    return jsonResponse({ error: "Interner Fehler" }, 500, cors);
  }
});
