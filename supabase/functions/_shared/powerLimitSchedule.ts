/**
 * Zeitplan der Leistungsbegrenzung eines Ladepunkts bzw. seiner Gruppe – reine Rechenlogik,
 * geteilt vom Leistungsgrenzen-Regler und vom gemeinsamen OCPP-Profil (singleProfileLimit.ts).
 */
export interface PowerLimitSchedule {
  enabled: boolean;
  mode: "allday" | "window";
  time_from: string; // "HH:mm"
  time_to: string; // "HH:mm"
  limit_type: "kw" | "minimal";
  limit_kw: number | null;
}

export const DEFAULT_POWER_LIMIT_SCHEDULE: PowerLimitSchedule = {
  enabled: false, mode: "allday", time_from: "18:00", time_to: "07:00", limit_type: "kw", limit_kw: null,
};

/** 6 A × 230 V einphasig ≈ kleinste Leistung, die die meisten Wallboxen zulassen. */
export const MINIMAL_KW_PER_CONNECTOR = 1.4;

export function toBerlinHHmm(d: Date): string {
  const fmt = new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false });
  return fmt.format(d).replace(".", ":");
}

/** Vergleich von HH:mm, auch über Mitternacht. */
export function isInsideWindow(now: string, from: string, to: string): boolean {
  if (from === to) return true;
  if (from < to) return now >= from && now < to;
  return now >= from || now < to;
}

export function effectivePowerLimitSchedule(raw: unknown): PowerLimitSchedule {
  if (!raw || typeof raw !== "object") return DEFAULT_POWER_LIMIT_SCHEDULE;
  const s = raw as Partial<PowerLimitSchedule>;
  return {
    enabled: Boolean(s.enabled),
    mode: s.mode === "window" ? "window" : "allday",
    time_from: typeof s.time_from === "string" ? s.time_from : "18:00",
    time_to: typeof s.time_to === "string" ? s.time_to : "07:00",
    limit_type: s.limit_type === "minimal" ? "minimal" : "kw",
    limit_kw: typeof s.limit_kw === "number" ? s.limit_kw : null,
  };
}

/**
 * Jetzt geltende Leistungsgrenze in kW; null = keine. Die Einstellung des Ladepunkts gilt vor der seiner Gruppe,
 * sobald sie eingeschaltet ist.
 */
export function powerLimitTarget(cpRaw: unknown, groupRaw: unknown, nowHHmm: string): { kw: number | null; schedule: PowerLimitSchedule } {
  const cp = effectivePowerLimitSchedule(cpRaw);
  const schedule = cp.enabled ? cp : effectivePowerLimitSchedule(groupRaw);
  let kw: number | null = null;
  if (schedule.enabled && (schedule.mode === "allday" || isInsideWindow(nowHHmm, schedule.time_from, schedule.time_to))) {
    if (schedule.limit_type === "minimal") kw = MINIMAL_KW_PER_CONNECTOR;
    else if (typeof schedule.limit_kw === "number" && schedule.limit_kw > 0) kw = schedule.limit_kw;
  }
  return { kw, schedule };
}
