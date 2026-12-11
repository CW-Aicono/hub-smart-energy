import { z } from "https://esm.sh/zod@3.23.8";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resolveCaller, canAdminTenant, serviceClient, jsonResponse } from "../_shared/authz.ts";
import { generateOcppPassword } from "../_shared/ocppPassword.ts";

/**
 * Erzeugt ein neues OCPP-Passwort für einen Ladepunkt und gibt es genau einmal zurück.
 * Gespeichert wird nur der Prüfwert (Trigger `store_charge_point_ocpp_password`), danach ist es für niemanden lesbar.
 * Der Tenant kommt aus dem Ladepunkt in der Datenbank, nie vom Browser. Jede Erzeugung wird protokolliert.
 */
const Body = z.object({ chargePointId: z.string().uuid() });

Deno.serve(async (req) => {
  const cors = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = serviceClient();
    const caller = await resolveCaller(req, svc);
    if (!caller || !caller.userId) return jsonResponse({ error: "unauthorized" }, 401, cors);
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return jsonResponse({ error: "invalid_body", fields: parsed.error.flatten().fieldErrors }, 400, cors);

    const { data: cp } = await svc.from("charge_points")
      .select("id, tenant_id, name, ocpp_id, data_source, ocpp_link, ocpp_password_set")
      .eq("id", parsed.data.chargePointId).maybeSingle();
    if (!cp) return jsonResponse({ error: "forbidden" }, 403, cors);

    // Portal-Zugriff nur mit Schreibrecht im technischen Bereich (can_portal_write), nicht allein über die Rolle.
    const portalRole = caller.roles.some((r) => r === "super_admin" || r.startsWith("portal_"));
    let allowed = false;
    if (portalRole) {
      const { data } = await svc.rpc("can_portal_write", { _uid: caller.userId, _area: "technical" });
      allowed = data === true;
    }
    if (!allowed && !caller.roles.includes("super_admin")) allowed = await canAdminTenant(svc, caller, cp.tenant_id);
    if (!allowed) return jsonResponse({ error: "forbidden" }, 403, cors);

    // Nur Ladepunkte, die per OCPP an AICONO melden: reine Modbus-Stationen und fremde Backends haben hier kein Passwort.
    if (cp.data_source === "loxone" && cp.ocpp_link !== "aicono") return jsonResponse({ error: "no_aicono_ocpp" }, 409, cors);
    if (!cp.ocpp_id) return jsonResponse({ error: "no_ocpp_id" }, 409, cors);

    const password = generateOcppPassword();
    const { error } = await svc.from("charge_points").update({ ocpp_password: password, auth_required: true }).eq("id", cp.id);
    if (error) {
      console.error("[ocpp-password-rotate] update failed", error.message);
      return jsonResponse({ error: "save_failed" }, 500, cors);
    }
    const { error: auditError } = await svc.from("audit_logs").insert({
      action: "charge_point.ocpp_password_rotated",
      entity_type: "charge_point",
      entity_id: cp.id,
      entity_label: cp.name,
      tenant_id: cp.tenant_id,
      actor_user_id: caller.userId,
      actor_email: caller.email,
      metadata: { had_password: cp.ocpp_password_set === true },
    });
    if (auditError) console.error("[ocpp-password-rotate] audit failed", auditError.message);

    return jsonResponse({ ok: true, password }, 200, cors);
  } catch (e) {
    console.error("[ocpp-password-rotate]", (e as Error).message);
    return jsonResponse({ error: "internal_error" }, 500, cors);
  }
});
