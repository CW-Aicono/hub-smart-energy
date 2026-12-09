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
  /** Leistung der Station im Zählerwert (gemessen aus 1070/1072); fehlt sie, gilt der letzte Sollwert. */
  stationKw?: number | null;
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
  const baseGridKw = i.gridKw - (i.stationKw ?? i.currentSetpointKw);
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

export type ZeroGridState = "active" | "outside_window" | "heartbeat_off" | "no_data" | "soc_unknown";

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
  // Fehlender oder veralteter Ladestand: weder laden noch entladen (Schutz vor Tiefentladung).
  if (i.socPct === null || !Number.isFinite(i.socPct)) return { setpointKw: 0, state: "soc_unknown" };
  const computed = computeStorageSetpointKw({ ...i, gridKw: i.gridKw, allowSelfDischarge: true });
  // Sperre beim Laden: Netzbezug trotz Ladesollwert → nicht weiter laden. Die Regel senkt nur, sie erhöht nie.
  const setpointKw = isChargeImportGuard(i.gridKw, i.currentSetpointKw) ? Math.min(computed, 0) : computed;
  return { setpointKw: setpointKw === 0 ? 0 : setpointKw, state: "active" };
}

/** Der Referenzzähler zeigt Bezug, obwohl zuletzt ein Ladesollwert galt. */
export function isChargeImportGuard(gridKw: number | null, currentSetpointKw: number): boolean {
  return gridKw !== null && Number.isFinite(gridKw) && gridKw > 0 && currentSetpointKw > 0;
}

/**
 * Begrenzt einen von Hand gesendeten Sollwert: Laden bis zur Ladegrenze,
 * Entladen höchstens bis zum Netzbezug ohne Speicher (nie ins Netz).
 * Ohne aktuellen Zählerwert ist Entladen nicht erlaubt.
 * Akkuschutz wie in der Automatik: bei unbekanntem Ladestand oder am Mindest-Ladestand kein Entladen,
 * ab 100 % kein Laden. Die Mindestleistung gilt im Handbetrieb nicht.
 */
export function clampManualSetpointKw(i: {
  requestedKw: number; gridKw: number | null; currentSetpointKw: number;
  maxChargeKw: number; maxDischargeKw: number;
  /** Ladestand in %, null = unbekannt (fehlend oder zu alt). */
  socPct: number | null; minSocPct?: number;
}): number {
  if (!Number.isFinite(i.requestedKw)) return 0;
  if (i.requestedKw >= 0) {
    if (i.socPct !== null && i.socPct >= 100) return 0;
    return round1(Math.min(i.requestedKw, Math.max(0, i.maxChargeKw)));
  }
  if (i.socPct === null || !Number.isFinite(i.socPct) || i.socPct <= (i.minSocPct ?? 5)) return 0;
  if (i.gridKw === null || !Number.isFinite(i.gridKw)) return 0;
  const baseGridKw = Math.max(0, i.gridKw - i.currentSetpointKw);
  const allowed = Math.min(-i.requestedKw, Math.max(0, i.maxDischargeKw), baseGridKw);
  const v = round1(Math.floor(allowed * 10) / 10);
  return v === 0 ? 0 : -v;
}

// ── Übergabe an den Miniserver ──

/** kW-Sollwert → Wert für den Miniserver-Eingang (ELMI Register 1200: 1 kW = 10000). */
export function toMiniserverSetpoint(kw: number, factor: number | null | undefined): number {
  const f = Number(factor);
  const use = Number.isFinite(f) && f > 0 ? f : 1;
  return Math.round(kw * use * 1000) / 1000;
}

export type HeartbeatMode = "pulse" | "counter" | "enable";
export const HEARTBEAT_INTERVAL_MS = 10_000;

/** Dauer der „1“ beim Impuls, danach setzt AICONO den Eingang selbst auf 0 zurück. */
export const HEARTBEAT_PULSE_MS = 2_000;

/**
 * Was AICONO alle 10 s an den Heartbeat-Eingang sendet:
 * pulse → 1 (und nach HEARTBEAT_PULSE_MS wieder 0, siehe heartbeatResetValue),
 * counter → Zähler 1…9999, der sich bei jedem Takt ändert,
 * enable → nichts (Miniserver taktet selbst).
 * Die ELMI wertet Register 1204 als Zahl aus, die sich mindestens alle 30 s ändern muss.
 */
export function heartbeatCommand(mode: string | null | undefined, nowMs: number): string | null {
  if (mode === "enable") return null;
  if (mode === "counter") return String(heartbeatCounter(nowMs));
  return "1";
}

/** Wert, auf den der Eingang nach dem Senden zurückgesetzt wird (nur Impuls), sonst null. */
export function heartbeatResetValue(mode: string | null | undefined): string | null {
  return mode === "enable" || mode === "counter" ? null : "0";
}

/**
 * Wert, der beim Ausschalten des Heartbeats an den Eingang geht: in jeder Signalart 0,
 * damit kein alter Impuls, Zählerwert oder die Freigabe 1 stehen bleibt.
 */
export function heartbeatOffValue(_mode?: string | null): string {
  return "0";
}

/** Wartezeit, nach der die 0 beim Ausschalten wiederholt wird (ein noch laufender Takt kann sie überschreiben). */
export const HEARTBEAT_OFF_REPEAT_MS = 3000;

/** Zählerwert 1…9999 des Heartbeats zum Zeitpunkt nowMs (ändert sich alle 10 s). */
export function heartbeatCounter(nowMs: number): number {
  return (Math.floor(nowMs / HEARTBEAT_INTERVAL_MS) % 9999) + 1;
}

/** Wie alt eine Heartbeat-Rückmeldung höchstens sein darf (Lesezyklus des Miniservers eingerechnet). */
export const HEARTBEAT_ACK_MAX_AGE_MS = 60_000;

/**
 * Prüft, ob die von der Station zurückgemeldete Zahl ein Zählerwert ist, den AICONO
 * in den letzten 60 s vor dem Ablesezeitpunkt gesendet hat. Nur dann kommt der
 * Heartbeat wirklich in den gesendeten Abständen bei der Station an.
 */
export function isHeartbeatAckFresh(ackValue: unknown, readAtMs: number): boolean {
  const v = typeof ackValue === "number" ? ackValue : Number(String(ackValue ?? "").replace(",", "."));
  if (!Number.isFinite(v) || !Number.isInteger(v) || !Number.isFinite(readAtMs)) return false;
  for (let age = 0; age <= HEARTBEAT_ACK_MAX_AGE_MS; age += HEARTBEAT_INTERVAL_MS) {
    if (heartbeatCounter(readAtMs - age) === v) return true;
  }
  return false;
}

/** Beim Impuls (1/0) wird die Rückmeldung höchstens so oft gespeichert (wenig Schreiblast). */
export const HEARTBEAT_ACK_SAVE_MS = 20_000;
/** Impuls (1/0): erst wenn die Rückmeldung so lange keine 1 mehr gezeigt hat, gilt die Station als offline. */
export const HEARTBEAT_PULSE_OFFLINE_MS = HEARTBEAT_ACK_MAX_AGE_MS + HEARTBEAT_ACK_SAVE_MS;

function ackNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Ist die Station laut Heartbeat-Rückmeldung (ELMI Register 1052) online?
 * - counter (und ohne Speicher): Rückmeldung 0 → sofort offline; sonst nur online, wenn sie
 *   einen in den letzten 60 s gesendeten Zählerwert zeigt.
 * - pulse (1/0): zwischen den Impulsen steht die Rückmeldung auf 0. Offline erst, wenn sie
 *   60 s lang keine 1 mehr gezeigt hat (seenAtMs = zuletzt ungleich 0 gelesen).
 * - enable (Miniserver taktet selbst): online, solange die Rückmeldung ungleich 0 ist.
 */
export function heartbeatAckOnline(i: {
  mode: string | null | undefined;
  ackValue: unknown;
  readAtMs: number;
  seenAtMs?: number | null;
  nowMs: number;
}): boolean {
  const v = ackNumber(i.ackValue);
  if (i.mode === "pulse") {
    const seen = Math.max(
      v !== null && v !== 0 && Number.isFinite(i.readAtMs) ? i.readAtMs : -Infinity,
      typeof i.seenAtMs === "number" && Number.isFinite(i.seenAtMs) ? i.seenAtMs : -Infinity,
    );
    return i.nowMs - seen <= HEARTBEAT_PULSE_OFFLINE_MS;
  }
  if (v === null || v === 0) return false;
  if (i.mode === "enable") return true;
  return isHeartbeatAckFresh(v, i.readAtMs);
}
