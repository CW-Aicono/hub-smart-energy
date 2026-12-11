// Ladevorgänge aus Modbus (ELMI ohne OCPP an AICONO): reine Logik, ein Schritt je Regellauf und Anschluss.
// Beginn und Ende aus den Statuswechseln (1308/1358), Energie = Stand des Energiezählers des Ladepunkts (1310/1360)
// am Ende; die Leistung über die Zeit ist nur Gegenprobe und Ersatz, wenn der Zählerwert fehlt.
// Information, nicht eichrechtskonform: kein Ladenutzer, nie abgerechnet.

/** Lücken zwischen zwei Lieferungen über 3 Minuten (plus Duldung eines Regeltakts) zählen nicht zur Energie. */
export const MODBUS_GAP_MAX_S = 210;
/** So lange ohne aktuelle Werte gilt die Verbindung als ausgefallen; ein offener Ladevorgang wird geschlossen. */
export const MODBUS_LOST_MS = 10 * 60_000;
/** Ohne verwertbaren Status zählt eine Ladeleistung ab 1 kW als „lädt“ (wie im Energiemanagement). */
export const MODBUS_CHARGING_MIN_KW = 1;
const STATUS_CHARGING = 3;
const STATUS_CONNECTED = [2, 3, 4];

export interface ModbusConnectorSample {
  /** Status des Ladepunkts (1308/1358); null oder 0 = unbekannt. */
  status: number | null;
  powerKw: number | null;
  /** Energiezähler des Ladepunkts in kWh; zählt je Ladevorgang. */
  energyKwh: number | null;
  evSocPct: number | null;
  /** true = die gelieferte Leistung liegt über der Nennleistung der Station und wurde verworfen (falsche Skalierung). */
  powerImplausible?: boolean;
}
export interface ModbusSessionState {
  lastAt: string;
  lastPowerKw: number | null;
  integralKwh: number;
  lastEnergyKwh: number | null;
  peakKw: number;
  evSocPct: number | null;
  /** Sekunden, die im Ersatzwert aus der Leistung fehlen (Lieferabstand zu groß oder Leistung nicht verwertbar). */
  gapS?: number;
  /** Mindestens eine Lieferung mit unplausibler Leistung (verworfen). */
  implausible?: boolean;
}
export interface OpenModbusSession { id: string; startTime: string; state: ModbusSessionState }
export interface ModbusSessionResult {
  energyKwh: number;
  energySource: "meter" | "power_integral";
  /** true = Zählerwert und Leistung über die Zeit weichen deutlich voneinander ab (nur Hinweis). */
  mismatch: boolean;
  /** true = Ersatzwert aus der Leistung mit Lücken: die Energie ist ein Mindestwert. */
  incomplete: boolean;
}
export type ModbusSessionAction =
  | { type: "open"; startTime: string; evSocStartPct: number | null; state: ModbusSessionState }
  | { type: "update"; id: string; state: ModbusSessionState; energyKwh: number }
  | { type: "close"; id: string; stopTime: string; reason: "status" | "connection_lost"; state: ModbusSessionState; result: ModbusSessionResult };

const fin = (v: number | null | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round3 = (n: number) => Math.round(n * 1000) / 1000;

export function modbusCharging(s: ModbusConnectorSample): boolean {
  const status = fin(s.status);
  if (status === STATUS_CHARGING) return true;
  if (status !== null && status !== 0) return false;
  return (fin(s.powerKw) ?? 0) >= MODBUS_CHARGING_MIN_KW;
}
/** Fahrzeug angeschlossen (lädt, pausiert oder fertig); ohne Status entscheidet die Leistung. */
export function modbusConnected(s: ModbusConnectorSample): boolean {
  const status = fin(s.status);
  if (status !== null && status !== 0) return STATUS_CONNECTED.includes(status);
  return (fin(s.powerKw) ?? 0) >= MODBUS_CHARGING_MIN_KW;
}

/** Energie eines Ladevorgangs: der Zählerstand am Ende; fehlt er, die Leistung über die Zeit (gekennzeichnet). */
export function modbusSessionEnergy(state: ModbusSessionState): ModbusSessionResult {
  const meter = fin(state.lastEnergyKwh);
  const integral = Math.max(0, state.integralKwh);
  const gaps = (state.gapS ?? 0) > 0 || !!state.implausible;
  // Zähler 0 und die Leistung ließ sich nicht durchgehend auswerten: kein belegter Wert, also Ersatzwert mit Kennzeichnung.
  const missing = meter === null || (meter <= 0 && (integral > 0.05 || gaps));
  if (missing) return { energyKwh: round3(integral), energySource: "power_integral", mismatch: false, incomplete: gaps };
  const mismatch = integral > 0 && Math.abs(meter - integral) > Math.max(1, meter * 0.2);
  return { energyKwh: round3(Math.max(0, meter)), energySource: "meter", mismatch, incomplete: false };
}

function advance(state: ModbusSessionState, sample: ModbusConnectorSample, at: string): ModbusSessionState {
  const dt = (Date.parse(at) - Date.parse(state.lastAt)) / 1000;
  const power = fin(sample.powerKw);
  let integralKwh = state.integralKwh;
  let gapS = state.gapS ?? 0;
  if (dt > 0 && dt <= MODBUS_GAP_MAX_S && state.lastPowerKw !== null) {
    integralKwh += ((Math.max(0, state.lastPowerKw) + Math.max(0, power ?? state.lastPowerKw)) / 2) * (dt / 3600);
  } else if (dt > 0) {
    // Dieser Abschnitt fehlt im Ersatzwert: festhalten statt stillschweigend zu wenig zu zählen.
    gapS += Math.round(dt);
  }
  const meter = fin(sample.energyKwh);
  return {
    lastAt: at,
    lastPowerKw: power,
    integralKwh: round3(integralKwh),
    // Der Zähler zählt je Ladevorgang hoch; ein kleinerer Wert am Ende (schon zurückgesetzt) ersetzt den letzten Stand nicht.
    lastEnergyKwh: meter !== null && (state.lastEnergyKwh === null || meter >= state.lastEnergyKwh) ? meter : state.lastEnergyKwh,
    peakKw: Math.max(state.peakKw, power ?? 0),
    evSocPct: fin(sample.evSocPct) !== null && (fin(sample.evSocPct) as number) > 0 ? fin(sample.evSocPct) : state.evSocPct,
    ...(gapS > 0 ? { gapS } : {}),
    ...(state.implausible || sample.powerImplausible ? { implausible: true } : {}),
  };
}

/**
 * Ein Schritt für einen Anschluss. `sample` = Werte der aktuellen Lieferung, null = keine aktuellen Werte.
 * `sampleAt` = Zeitpunkt der Lieferung. Liefert null, wenn nichts zu tun ist.
 */
export function stepModbusSession(i: {
  open: OpenModbusSession | null;
  sample: ModbusConnectorSample | null;
  sampleAt: string | null;
  now: Date;
}): ModbusSessionAction | null {
  const { open } = i;
  if (!i.sample || !i.sampleAt) {
    // Verbindungsausfall mitten im Laden: mit dem letzten bekannten Stand schließen und kennzeichnen.
    if (open && i.now.getTime() - Date.parse(open.state.lastAt) > MODBUS_LOST_MS) {
      return { type: "close", id: open.id, stopTime: open.state.lastAt, reason: "connection_lost", state: open.state, result: modbusSessionEnergy(open.state) };
    }
    return null;
  }
  if (!open) {
    if (!modbusCharging(i.sample)) return null;
    const power = fin(i.sample.powerKw);
    const soc = fin(i.sample.evSocPct);
    return {
      type: "open", startTime: i.sampleAt, evSocStartPct: soc !== null && soc > 0 ? soc : null,
      state: { lastAt: i.sampleAt, lastPowerKw: power, integralKwh: 0, lastEnergyKwh: fin(i.sample.energyKwh), peakKw: Math.max(0, power ?? 0), evSocPct: soc !== null && soc > 0 ? soc : null, ...(i.sample.powerImplausible ? { implausible: true } : {}) },
    };
  }
  // Dieselbe Lieferung ein zweites Mal (Sofort-Lauf): nichts doppelt zählen.
  if (Date.parse(i.sampleAt) <= Date.parse(open.state.lastAt)) return null;
  if (modbusConnected(i.sample)) {
    const state = advance(open.state, i.sample, i.sampleAt);
    return { type: "update", id: open.id, state, energyKwh: modbusSessionEnergy(state).energyKwh };
  }
  // Fahrzeug abgesteckt: der Zähler kann schon zurückgesetzt sein, die Leistung zählt bis zu dieser Lieferung.
  const state = advance(open.state, { ...i.sample, powerKw: 0 }, i.sampleAt);
  return { type: "close", id: open.id, stopTime: i.sampleAt, reason: "status", state, result: modbusSessionEnergy(state) };
}
