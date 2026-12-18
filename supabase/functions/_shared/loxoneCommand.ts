/** Sendet einen Zahlenwert oder „pulse“ an einen (virtuellen) Eingang des Loxone Miniservers. Gibt null oder die Fehlermeldung zurück. */
export async function sendLoxoneValue(locationIntegrationId: string, controlUuid: string, value: number | string): Promise<string | null> {
  try {
    const resp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/loxone-api`, {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "executeCommand", locationIntegrationId, controlUuid, commandValue: String(value) }),
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok || body?.success === false) return String(body?.error || `HTTP ${resp.status}`).slice(0, 300);
    return null;
  } catch (e) {
    return String((e as Error).message).slice(0, 300);
  }
}

/** Liest einen einzelnen Wert vom Miniserver (nie für Text- oder Heartbeat-Eingänge verwenden). Gibt die Zahl oder null zurück. */
export async function readLoxoneValue(locationIntegrationId: string, controlUuid: string): Promise<number | null> {
  try {
    const resp = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/loxone-api`, {
      method: "POST",
      headers: { Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "readState", locationIntegrationId, controlUuid }),
    });
    const body = await resp.json().catch(() => ({}));
    const n = typeof body?.value === "number" ? body.value : Number(String(body?.value ?? "").replace(",", "."));
    return resp.ok && body?.value !== null && body?.value !== undefined && body?.value !== "" && Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}
