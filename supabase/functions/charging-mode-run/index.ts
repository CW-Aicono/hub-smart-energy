import { z } from "https://esm.sh/zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCaller, canAdminTenant, serviceClient, jsonResponse } from "../_shared/authz.ts";
import { isProfileControlled } from "../_shared/chargePointControl.ts";

/**
 * Sofort-Lauf des PV-Reglers für einen Ladepunkt, nachdem ein Lademodus oder die Nutzung geändert wurde.
 * Der Tenant kommt aus dem Ladepunkt in der Datenbank, nie vom Browser. Über Modbus geregelte Stationen
 * (und markierte Einträge derselben Station) werden abgelehnt: dort regelt nur das Energiemanagement.
 * Ein-Profil-Stationen (ELMI nur mit OCPP) ebenso: dort gibt es keine Lademodi, nur das eine gemeinsame Profil.
 */
const Body = z.object({ chargePointId: z.string().uuid() });

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = serviceClient();
    const caller = await resolveCaller(req, svc);
    if (!caller) return jsonResponse({ error: "unauthorized" }, 401, cors);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: "invalid_body", fields: parsed.error.flatten().fieldErrors }, 400, cors);

    const { data: cp } = await svc.from("charge_points")
      .select("id, tenant_id, data_source, controlled_by_charge_point_id, station_template, ocpp_link")
      .eq("id", parsed.data.chargePointId).maybeSingle();
    if (!cp) return jsonResponse({ error: "forbidden" }, 403, cors);
    // Portal-Zugriff nur mit Schreibrecht im technischen Bereich (can_portal_write), nicht allein über die Rolle.
    const portalRole = caller.roles.some((r) => r === "super_admin" || r.startsWith("portal_"));
    let allowed = caller.internal;
    if (!allowed && portalRole && caller.userId) {
      const { data } = await svc.rpc("can_portal_write", { _uid: caller.userId, _area: "technical" });
      allowed = data === true;
    }
    if (!allowed && !caller.roles.includes("super_admin")) allowed = await canAdminTenant(svc, caller, cp.tenant_id);
    if (!allowed) return jsonResponse({ error: "forbidden" }, 403, cors);
    if (!isProfileControlled(cp)) return jsonResponse({ error: "station_controlled" }, 409, cors);

    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/solar-charging-scheduler`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
      body: JSON.stringify({ charge_point_id: cp.id }),
    });
    const result = await res.json().catch(() => null);
    if (!res.ok) return jsonResponse({ error: "run_failed" }, 502, cors);
    return jsonResponse({ ok: true, processed: result?.processed ?? 0 }, 200, cors);
  } catch (e) {
    console.error("[charging-mode-run]", (e as Error).message);
    return jsonResponse({ error: "internal_error" }, 500, cors);
  }
});
