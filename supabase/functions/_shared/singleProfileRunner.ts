// Sendet das eine gemeinsame OCPP-Profil einer Ein-Profil-Station (ELMI „Nur OCPP an AICONO“).
// Aufrufer: power-limit-scheduler (regelmäßig), grid-curtailment-apply und die Lastmanagement-Regler (sofort nach ihrer
// Vorgabe) sowie station-ocpp-control (nach dem Speichern der statischen Grenze). Gerechnet wird nur in singleProfileLimit.ts.
import { usesSingleOcppProfile } from "./chargePointControl.ts";
import { fetchStationCurtailmentKw } from "./gridCurtailment.ts";
import { powerLimitTarget, toBerlinHHmm } from "./powerLimitSchedule.ts";
import {
  ampsToKw, DLM_INTENT_SOURCES, parseOcppStaticLimit, SINGLE_PROFILE_PURPOSE, SINGLE_PROFILE_SOURCE, singleProfileCommand, singleProfileLimit,
  staticOcppLimitKw, type SingleLimit,
} from "./singleProfileLimit.ts";
import { stationTemplateOf } from "./stationTemplates.ts";

export const SINGLE_PROFILE_CP_COLUMNS =
  "id, tenant_id, ocpp_id, group_id, power_limit_schedule, ocpp_static_limit, ws_connected, data_source, ocpp_link, station_template, controlled_by_charge_point_id";

export interface SingleProfileResult {
  charge_point_id: string;
  action: "not_single_profile" | "unchanged" | "skipped_offline" | "queued" | "cleared" | "unsupported_unit" | "error";
  limit_w: number | null;
  by: SingleLimit["by"] | null;
  detail?: string;
}

/**
 * Vorgabe eines Lastmanagement-Reglers für eine Ein-Profil-Station merken: An solche Stationen geht kein eigenes
 * Lastmanagement-Profil; der Wert fließt in das gemeinsame Profil ein. null = Vorgabe aufheben.
 */
// deno-lint-ignore no-explicit-any
export async function writeSingleProfileIntent(admin: any, cpId: string, source: (typeof DLM_INTENT_SOURCES)[number], amps: number | null, metadata: Record<string, unknown> = {}) {
  if (amps === null) {
    await admin.from("charge_point_active_profile").delete().eq("charge_point_id", cpId).eq("connector_id", 0).eq("source", source);
    return;
  }
  await admin.from("charge_point_active_profile").upsert({
    charge_point_id: cpId, connector_id: 0, profile_purpose: "TxDefaultProfile", source,
    current_limit_a: amps, applied_at: new Date().toISOString(), metadata: { ...metadata, intent_only: true },
  }, { onConflict: "charge_point_id,connector_id,profile_purpose,source" });
}

/** Alle Grenzen einer Ein-Profil-Station lesen, den kleinsten Wert bilden und höchstens einen Befehl einreihen. */
// deno-lint-ignore no-explicit-any
export async function applySingleProfile(admin: any, chargePointId: string, now: Date = new Date()): Promise<SingleProfileResult> {
  const none = { charge_point_id: chargePointId, limit_w: null, by: null };
  try {
    const { data: cp, error } = await admin.from("charge_points").select(SINGLE_PROFILE_CP_COLUMNS).eq("id", chargePointId).maybeSingle();
    if (error) throw error;
    if (!cp || !usesSingleOcppProfile(cp)) return { ...none, action: "not_single_profile" };
    const tpl = stationTemplateOf(cp)!;

    const [{ data: group }, { data: markers, error: markerError }, curtailmentKw] = await Promise.all([
      cp.group_id ? admin.from("charge_point_groups").select("energy_settings").eq("id", cp.group_id).maybeSingle() : Promise.resolve({ data: null }),
      admin.from("charge_point_active_profile").select("source, current_limit_a, current_limit_w").eq("charge_point_id", cp.id).eq("connector_id", 0),
      fetchStationCurtailmentKw(admin, { tenant_id: cp.tenant_id, charge_point_id: cp.id }, now),
    ]);
    if (markerError) throw markerError;

    // deno-lint-ignore no-explicit-any
    const dlmAmps = (markers ?? []).filter((m: any) => (DLM_INTENT_SOURCES as readonly string[]).includes(m.source) && m.current_limit_a != null)
      // deno-lint-ignore no-explicit-any
      .map((m: any) => Number(m.current_limit_a)).filter((a: number) => Number.isFinite(a));
    const limit = singleProfileLimit({
      // deno-lint-ignore no-explicit-any
      powerLimitKw: powerLimitTarget(cp.power_limit_schedule, (group?.energy_settings as any)?.power_limit_schedule, toBerlinHHmm(now)).kw,
      staticKw: staticOcppLimitKw(parseOcppStaticLimit(cp.ocpp_static_limit)),
      dlmKw: dlmAmps.length ? ampsToKw(Math.min(...dlmAmps)) : null,
      curtailmentKw,
    });
    const targetW = limit?.limitW ?? null;
    const by = limit?.by ?? null;

    // deno-lint-ignore no-explicit-any
    const active = (markers ?? []).find((m: any) => m.source === SINGLE_PROFILE_SOURCE);
    const activeW = active?.current_limit_w != null ? Number(active.current_limit_w) : null;
    if (activeW === targetW) return { charge_point_id: cp.id, action: "unchanged", limit_w: targetW, by };
    // Getrennt: nichts merken, der nächste Lauf versucht es erneut.
    if (!cp.ws_connected) return { charge_point_id: cp.id, action: "skipped_offline", limit_w: targetW, by };

    const cmd = singleProfileCommand(targetW, { unit: tpl.ocppProfileUnit, stackLevel: tpl.ocppProfileStackLevel });
    if (!cmd) return { charge_point_id: cp.id, action: "unsupported_unit", limit_w: targetW, by };
    const { error: insErr } = await admin.from("pending_ocpp_commands").insert({ charge_point_ocpp_id: cp.ocpp_id, command: cmd.command, payload: cmd.payload, status: "pending" });
    if (insErr) return { charge_point_id: cp.id, action: "error", limit_w: targetW, by, detail: insErr.message };

    if (targetW === null) {
      await admin.from("charge_point_active_profile").delete().eq("charge_point_id", cp.id).eq("connector_id", 0).eq("source", SINGLE_PROFILE_SOURCE);
      return { charge_point_id: cp.id, action: "cleared", limit_w: null, by: null };
    }
    await admin.from("charge_point_active_profile").upsert({
      charge_point_id: cp.id, connector_id: 0, profile_purpose: SINGLE_PROFILE_PURPOSE, source: SINGLE_PROFILE_SOURCE,
      current_limit_w: targetW, current_limit_a: null, applied_at: now.toISOString(), metadata: { command: cmd.command, by, parts: limit!.parts },
    }, { onConflict: "charge_point_id,connector_id,profile_purpose,source" });
    return { charge_point_id: cp.id, action: "queued", limit_w: targetW, by };
  } catch (e) {
    console.warn("[single-profile]", chargePointId, (e as Error).message);
    return { ...none, action: "error", detail: (e as Error).message };
  }
}
