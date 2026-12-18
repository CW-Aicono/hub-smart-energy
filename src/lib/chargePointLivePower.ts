export interface ConnectorLivePower {
  powerKw: number | null;
  estimated?: boolean;
  currentByPhase?: Record<string, number>;
  status?: string;
}
export interface PowerSample {
  connector_id: number; measurand: string; phase: string | null; unit: string | null;
  value: number; sampled_at: string;
}
export const LIVE_POWER_MAX_AGE_MS = 5 * 60_000;
/** Keeps connector/phase identity; never duplicates a station total across connectors. */
export function connectorLivePower(samples: PowerSample[], now = Date.now()): Record<number, ConnectorLivePower> {
  const grouped = new Map<number, Map<string, PowerSample>>();
  for (const sample of samples) {
    const age = now - Date.parse(sample.sampled_at);
    if (!Number.isFinite(age) || age < 0 || age > LIVE_POWER_MAX_AGE_MS || !Number.isFinite(sample.value)) continue;
    let group = grouped.get(sample.connector_id);
    if (!group) { group = new Map(); grouped.set(sample.connector_id, group); }
    const key = `${sample.measurand}|${sample.phase ?? ""}`;
    const prev = group.get(key);
    if (!prev || prev.sampled_at < sample.sampled_at) group.set(key, sample);
  }
  const result: Record<number, ConnectorLivePower> = {};
  for (const [id, group] of grouped) {
    const currents: Record<string, number> = {};
    const volts: Record<string, number> = {};
    const phasePower: Record<string, number> = {};
    let total: number | null = null;
    for (const sample of group.values()) {
      const unit = (sample.unit ?? "").toLowerCase();
      const phase = sample.phase ?? "";
      if (sample.measurand === "Power.Active.Import" && (!unit || unit === "w" || unit === "kw")) {
        const kw = sample.value * (unit === "kw" ? 1 : 0.001);
        if (!phase) total = kw;
        else if (/^L[123]$/.test(phase)) phasePower[phase] = kw;
      }
      if (sample.measurand === "Current.Import" && (!unit || unit === "a")) currents[phase] = sample.value;
      if (sample.measurand === "Voltage" && (!unit || unit === "v") && (!phase || /^L[123](-N)?$/.test(phase))) volts[phase.replace("-N", "")] = sample.value;
    }
    const phases = Object.keys(phasePower);
    let kw = total ?? (phases.length ? phases.reduce((sum, phase) => sum + phasePower[phase], 0) : null);
    let estimated = false;
    // Only paired, explicitly identified phase readings; no invented phase count or power factor.
    const paired = ["L1", "L2", "L3"].filter((phase) => currents[phase] !== undefined && volts[phase] !== undefined);
    if (kw === null && paired.length) {
      kw = paired.reduce((sum, phase) => sum + currents[phase] * volts[phase] / 1000, 0);
      estimated = true;
    }
    result[id] = { powerKw: kw, estimated, currentByPhase: currents };
  }
  return result;
}
export function totalConnectorPower(values: Record<number, ConnectorLivePower>, connectorIds: number[]): number | null {
  if (values[0]?.powerKw !== null && values[0]?.powerKw !== undefined) return values[0].powerKw;
  if (!connectorIds.length || connectorIds.some((id) => values[id]?.powerKw === null || values[id]?.powerKw === undefined)) return null;
  return connectorIds.reduce((sum, id) => sum + (values[id]?.powerKw ?? 0), 0);
}
