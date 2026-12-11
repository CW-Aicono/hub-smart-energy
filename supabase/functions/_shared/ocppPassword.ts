/**
 * OCPP-Passwort einer Wallbox (Basic Auth beim Verbindungsaufbau).
 * Gespeichert wird nur der SHA-256-Prüfwert (`charge_point_ocpp_credentials`), nie das Passwort selbst.
 * Rein und ohne Datenbank, damit die Entscheidung testbar bleibt.
 */

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** 24 Zeichen aus Buchstaben und Ziffern (etwa 142 Bit), ohne Sonderzeichen, die Wallbox-Menüs ablehnen. */
export function generateOcppPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const out: string[] = [];
  // Verwerfen statt Modulo, damit jedes Zeichen gleich wahrscheinlich ist.
  const limit = 256 - (256 % alphabet.length);
  while (out.length < 24) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    for (const b of bytes) {
      if (b < limit && out.length < 24) out.push(alphabet[b % alphabet.length]);
    }
  }
  return out.join("");
}

/** Passwort aus dem Header `Authorization: Basic …`; null, wenn der Header fehlt oder nicht lesbar ist. */
export function basicAuthPassword(authHeader: string | null | undefined): string | null {
  if (!authHeader || !authHeader.startsWith("Basic ")) return null;
  try {
    const decoded = atob(authHeader.substring(6));
    const idx = decoded.indexOf(":");
    return idx >= 0 ? decoded.substring(idx + 1) : "";
  } catch {
    return null;
  }
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface OcppPasswordState {
  authRequired: boolean;
  /** `charge_points.ocpp_password_set`; undefined = Datenbank vor der Umstellung auf den Prüfwert. */
  passwordSet: boolean | undefined;
  /** Gespeicherter Prüfwert; null, wenn keiner vorhanden ist. */
  passwordHash: string | null;
  /** Nur für Datenbanken vor der Umstellung: das dort noch lesbare Passwort. */
  legacyPassword: string | null;
}

export type OcppPasswordResult = "accepted" | "skipped" | "rejected";

/**
 * „skipped“: keine Anmeldung verlangt oder kein Passwort hinterlegt (wie bisher).
 * Ist ein Passwort hinterlegt, aber der Prüfwert fehlt, wird abgelehnt – nie ohne Prüfung angenommen.
 */
export async function checkOcppPassword(state: OcppPasswordState, authHeader: string | null | undefined): Promise<OcppPasswordResult> {
  if (!state.authRequired) return "skipped";
  const provided = basicAuthPassword(authHeader);
  if (state.passwordSet === undefined) {
    if (!state.legacyPassword) return "skipped";
    return provided !== null && sameText(provided, state.legacyPassword) ? "accepted" : "rejected";
  }
  if (!state.passwordSet) return "skipped";
  if (!state.passwordHash || provided === null) return "rejected";
  return sameText(await sha256Hex(provided), state.passwordHash) ? "accepted" : "rejected";
}
