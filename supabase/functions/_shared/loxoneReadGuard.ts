/**
 * Loxone: `/jdev/sps/io/<uuid>/all` ist nur für Bausteine eine Abfrage. Bei einem
 * virtuellen Texteingang nimmt der Miniserver „all“ als neuen Wert an und schreibt
 * ihn in den Eingang. Solche Eingänge und hinterlegte Heartbeat-Eingänge werden
 * deshalb nie abgefragt.
 */
const WRITE_ONLY_CONTROL_TYPES = new Set(["textinput"]);

export function isWriteOnlyControlType(type: string | null | undefined): boolean {
  return WRITE_ONLY_CONTROL_TYPES.has(String(type ?? "").toLowerCase());
}

export function shouldSkipStateRead(
  controlUuid: string,
  controlType: string | null | undefined,
  protectedUuids: Iterable<string> = [],
): boolean {
  if (isWriteOnlyControlType(controlType)) return true;
  const id = controlUuid.toLowerCase();
  for (const p of protectedUuids) if (String(p).toLowerCase() === id) return true;
  return false;
}
