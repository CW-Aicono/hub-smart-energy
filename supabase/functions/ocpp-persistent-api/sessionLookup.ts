// Auswahl der Lade-Session zu einer OCPP-Transaktion.
// Zu einer transactionId können mehrere Zeilen existieren (z. B. Offline-Nachlieferung,
// doppelter Start). Dann darf die Abfrage nicht scheitern — sonst bekommt die Ladestation
// auf StopTransaction einen Fehler und wiederholt die Meldung endlos.

export interface SessionCandidate {
  id: string;
  meter_start: number | null;
  start_time?: string | null;
  stop_time?: string | null;
}

/** Bevorzugt die noch offene Session, sonst die zuletzt gestartete. */
export function pickSessionForTransaction<T extends SessionCandidate>(rows: T[] | null | undefined): T | null {
  const list = (rows ?? []).filter(Boolean);
  if (list.length === 0) return null;
  const ts = (v: string | null | undefined) => {
    const n = v ? Date.parse(v) : NaN;
    return Number.isFinite(n) ? n : 0;
  };
  return [...list].sort((a, b) => {
    const aOpen = a.stop_time ? 1 : 0;
    const bOpen = b.stop_time ? 1 : 0;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return ts(b.start_time) - ts(a.start_time);
  })[0];
}
