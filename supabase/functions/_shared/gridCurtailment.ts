// § 14a: Abregelung des Netzbetreibers für Stationen mit Modbus-Regelung (ELMI).
// OCPP-Ladepunkte bekommen die Abregelung als Ladeprofil (grid-curtailment-apply); an einer Station mit
// Modbus-Regelung begrenzt sie stattdessen den Netzbezug der Station im Energiemanagement (Register 1200).

/** § 14a Abs. 2 EnWG: nie unter 4,2 kW abregeln. */
export const CURTAILMENT_MIN_KW = 4.2;

/** Erlaubter Netzbezug der Station während einer Abregelung: Anteil der Nennleistung, nie unter der Mindestleistung. */
export function curtailmentCapKw(i: { percent: number; maxPowerKw: number | null | undefined; minPowerKw: number | null | undefined }): number {
  const percent = Math.max(0, Math.min(100, Number(i.percent) || 0));
  const max = Number(i.maxPowerKw);
  const min = Math.max(CURTAILMENT_MIN_KW, Number(i.minPowerKw) || 0);
  const share = Number.isFinite(max) && max > 0 ? (max * percent) / 100 : 0;
  return Math.round(Math.max(min, share) * 10) / 10;
}

/** Kleinster Wert mehrerer gleichzeitig aktiver Abregelungen; null = keine aktiv. */
export function strictestCurtailmentKw(caps: Array<number | null | undefined>): number | null {
  const values = caps.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  return values.length ? Math.min(...values) : null;
}

/**
 * Aktive Abregelung für die Station eines Speichers; null = keine. Wirft nie: ein Lesefehler stoppt die Regelung nicht,
 * er steht im Protokoll der Funktion.
 */
// deno-lint-ignore no-explicit-any
export async function fetchStationCurtailmentKw(admin: any, s: { tenant_id: string; charge_point_id?: string | null }, now = new Date()): Promise<number | null> {
  try {
    if (!s.charge_point_id) return null;
    const { data: devices, error } = await admin.from("steuve_devices")
      .select("connection_id, min_power_kw")
      .eq("tenant_id", s.tenant_id).eq("device_type", "charge_point").eq("device_ref_id", s.charge_point_id).eq("active", true);
    if (error) throw error;
    if (!devices?.length) return null;
    const iso = now.toISOString();
    const [{ data: events, error: evError }, { data: cp }] = await Promise.all([
      admin.from("grid_curtailment_events")
        .select("connection_id, curtailment_percent, received_at")
        .eq("tenant_id", s.tenant_id)
        // deno-lint-ignore no-explicit-any
        .in("connection_id", devices.map((d: any) => d.connection_id))
        .lte("valid_from", iso).gte("valid_until", iso)
        .order("received_at", { ascending: false }),
      admin.from("charge_points").select("max_power_kw").eq("id", s.charge_point_id).maybeSingle(),
    ]);
    if (evError) throw evError;
    const caps: number[] = [];
    // deno-lint-ignore no-explicit-any
    for (const d of devices as any[]) {
      // Je Netzbetreiber-Verbindung gilt die zuletzt empfangene, noch gültige Vorgabe.
      // deno-lint-ignore no-explicit-any
      const ev = (events ?? []).find((e: any) => e.connection_id === d.connection_id);
      if (ev) caps.push(curtailmentCapKw({ percent: ev.curtailment_percent, maxPowerKw: cp?.max_power_kw, minPowerKw: d.min_power_kw }));
    }
    return strictestCurtailmentKw(caps);
  } catch (e) {
    console.warn("[grid-curtailment] station:", (e as Error).message);
    return null;
  }
}
