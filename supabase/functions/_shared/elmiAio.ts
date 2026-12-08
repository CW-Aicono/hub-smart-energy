/**
 * ELMI All-in-One (Modbus TCP Protokoll v1.4) – reine Rechenlogik.
 * Keine Deno-/Node-Abhängigkeiten, damit Edge Functions und Vitest sie teilen.
 *
 * Vorzeichen: Sollwert > 0 = Speicher lädt, < 0 = Speicher entlädt.
 * Netzleistung: > 0 = Netzbezug, < 0 = Einspeisung (PV-Überschuss).
 */

/** Zwei 16-Bit-Register (Big-Endian) → Wert mit Skalierung. */
export function decodeRegisters32(hi: number, lo: number, signed: boolean, scale = 0.1): number {
  let raw = ((hi & 0xffff) * 0x10000) + (lo & 0xffff);
  if (signed && raw >= 0x80000000) raw -= 0x100000000;
  return Math.round(raw * scale * 1000) / 1000;
}

/** Wert in Watt → zwei Register für 1200/1201 (SINT32, Skalierung 0,1). */
export function encodeSetpointW(watts: number): [number, number] {
  let raw = Math.round(watts * 10);
  if (raw < 0) raw += 0x100000000;
  return [Math.floor(raw / 0x10000) & 0xffff, raw & 0xffff];
}

export interface StorageSetpointInput {
  /** Aktuelle Netzleistung am Netzverknüpfungspunkt in kW (+ Bezug, − Einspeisung). */
  gridKw: number;
  /** Zuletzt gesetzter Speicher-Sollwert in kW (bereits in gridKw enthalten). */
  currentSetpointKw: number;
  /** Sicherheitsabstand in kW. */
  bufferKw: number;
  /** Mindestleistung der AiO (Standard 5 kW). */
  minKw: number;
  /** Maximale Ladeleistung (Register 1074) in kW. */
  maxChargeKw: number;
  /** Maximale Entladeleistung (Register 1076) in kW. */
  maxDischargeKw: number;
  /** Ladestand in %, null = unbekannt. */
  socPct: number | null;
  /** Entladen zur Deckung des eigenen Verbrauchs erlaubt. */
  allowSelfDischarge: boolean;
  /** Ladestand, unter dem nicht mehr entladen wird (Standard 5 %). */
  minSocPct?: number;
}

/**
 * Berechnet den Sollwert so, dass der Netzanschluss Richtung 0 geregelt wird.
 * Entladen ins Netz ist ausgeschlossen: Entladeleistung ist nie größer als der
 * Netzbezug ohne Speicher.
 */
export function computeStorageSetpointKw(i: StorageSetpointInput): number {
  // Netzleistung ohne den Speicher
  const baseGridKw = i.gridKw - i.currentSetpointKw;
  const min = Math.max(0, i.minKw);

  if (baseGridKw < 0) {
    // PV-Überschuss → laden
    if (i.socPct !== null && i.socPct >= 100) return 0;
    const target = -baseGridKw - i.bufferKw;
    if (target < min) return 0;
    return round1(Math.min(target, Math.max(0, i.maxChargeKw)));
  }

  // Netzbezug → ggf. entladen (nur Eigenverbrauch)
  if (!i.allowSelfDischarge) return 0;
  const minSoc = i.minSocPct ?? 5;
  if (i.socPct !== null && i.socPct <= minSoc) return 0;
  const target = baseGridKw - i.bufferKw;
  if (target < min) return 0;
  return -round1(Math.min(target, Math.max(0, i.maxDischargeKw)));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

// ── Nullregelung am Hausanschluss (Zeitfenster, Heartbeat, Handsollwert) ──

/** "22:00" oder "22:00:00" → Minuten seit Mitternacht. */
export function minutesOfDay(hhmm: string): number {
  const [h, m] = String(hhmm ?? "").split(":").map((p) => Number(p));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return ((h * 60 + m) % 1440 + 1440) % 1440;
}

/** Minuten seit Mitternacht in Europe/Berlin. */
export function berlinMinutesOfDay(d: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/** Zeitfenster inkl. Start, exkl. Ende; über Mitternacht erlaubt (22:00–08:00). Start = Ende → ganzer Tag. */
export function isWithinWindow(nowMinutes: number, start: string, end: string): boolean {
  const s = minutesOfDay(start);
  const e = minutesOfDay(end);
  if (s === e) return true;
  return s < e ? nowMinutes >= s && nowMinutes < e : nowMinutes >= s || nowMinutes < e;
}

export type ZeroGridState = "active" | "outside_window" | "heartbeat_off" | "no_data";

export interface ZeroGridInput extends Omit<StorageSetpointInput, "gridKw" | "allowSelfDischarge"> {
  /** Netzleistung am Referenzzähler, null = kein aktueller Wert. */
  gridKw: number | null;
  scheduleMode: "always" | "window";
  windowStart: string;
  windowEnd: string;
  nowMinutes: number;
  /** false, wenn ein Heartbeat-Eingang hinterlegt, der Heartbeat aber ausgeschaltet ist. */
  heartbeatOk: boolean;
}

/**
 * Nullregelung: regelt den Hausanschluss Richtung 0 kW. Außerhalb des
 * Zeitfensters, ohne Heartbeat und ohne aktuellen Zählerwert ist der Sollwert 0.
 */
export function computeZeroGridSetpoint(i: ZeroGridInput): { setpointKw: number; state: ZeroGridState } {
  if (!i.heartbeatOk) return { setpointKw: 0, state: "heartbeat_off" };
  if (i.scheduleMode === "window" && !isWithinWindow(i.nowMinutes, i.windowStart, i.windowEnd)) {
    return { setpointKw: 0, state: "outside_window" };
  }
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return { setpointKw: 0, state: "no_data" };
  const setpointKw = computeStorageSetpointKw({ ...i, gridKw: i.gridKw, allowSelfDischarge: true });
  return { setpointKw: setpointKw === 0 ? 0 : setpointKw, state: "active" };
}

/**
 * Begrenzt einen von Hand gesendeten Sollwert: Laden bis zur Ladegrenze,
 * Entladen höchstens bis zum Netzbezug ohne Speicher (nie ins Netz).
 * Ohne aktuellen Zählerwert ist Entladen nicht erlaubt.
 */
export function clampManualSetpointKw(i: {
  requestedKw: number; gridKw: number | null; currentSetpointKw: number;
  maxChargeKw: number; maxDischargeKw: number;
}): number {
  if (!Number.isFinite(i.requestedKw)) return 0;
  if (i.requestedKw >= 0) return round1(Math.min(i.requestedKw, Math.max(0, i.maxChargeKw)));
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return 0;
  const baseGridKw = Math.max(0, i.gridKw - i.currentSetpointKw);
  const allowed = Math.min(-i.requestedKw, Math.max(0, i.maxDischargeKw), baseGridKw);
  const v = round1(Math.floor(allowed * 10) / 10);
  return v === 0 ? 0 : -v;
}
