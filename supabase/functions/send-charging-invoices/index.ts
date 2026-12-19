import { resolveCaller, canAdminTenant, escapeHtml as escHtml } from "../_shared/authz.ts";
import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "npm:resend@2.0.0";
import { getCorsHeaders } from "../_shared/cors.ts";
import { resendFrom } from "../_shared/resend-from.ts";

function formatDE(n: number, decimals = 2): string {
  return n.toLocaleString("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function formatDateDE(d: string): string {
  const parts = d.split("-");
  if (parts.length === 3) return `${parts[2]}.${parts[1]}.${parts[0]}`;
  return d;
}

/**
 * K1 Eichrecht: HMAC-SHA256 Token für public-ocmf-download.
 * Muss identisch sein zur Berechnung in supabase/functions/public-ocmf-download.
 */
async function ocmfDownloadToken(sessionId: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(sessionId));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}



function getLastMonth(): { from: string; to: string; label: string } {
  const now = new Date();
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  const month = now.getMonth() === 0 ? 12 : now.getMonth();
  const from = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(year, month, 0).getDate();
  const to = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const monthNames = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  return { from, to, label: `${monthNames[month - 1]} ${year}` };
}

/** Resolve tariff: user > group > active default */
function resolveTariff(user: any, group: any, allTariffs: any[]): any {
  if (user.tariff_id) {
    const t = allTariffs.find((t: any) => t.id === user.tariff_id);
    if (t) return t;
  }
  if (group?.tariff_id) {
    const t = allTariffs.find((t: any) => t.id === group.tariff_id);
    if (t) return t;
  }
  return allTariffs.find((t: any) => t.is_active) || null;
}

function buildInvoiceHTML(
  invoiceNumber: string,
  userName: string,
  userEmail: string,
  userTags: { tag: string; label: string | null }[],
  sessions: any[],
  tariffName: string,
  pricePerKwh: number,
  baseFee: number,
  idleFeePerMinute: number,
  idleFeeGraceMinutes: number,
  currency: string,
  netAmount: number,
  taxAmount: number,
  totalAmount: number,
  taxRatePercent: number,
  totalEnergy: number,
  totalIdleFee: number,
  period: { from: string; to: string; label: string },
  tenantName: string,
  logoUrl: string | null,
  primaryColor: string,
  accentColor: string,
  invoiceDate: string,
): string {
  // Escape every user/admin-controlled value before it reaches the HTML template.
  invoiceNumber = escHtml(invoiceNumber);
  userName = escHtml(userName);
  userEmail = escHtml(userEmail);
  userTags = userTags.map((t) => ({ tag: escHtml(t.tag), label: t.label == null ? null : escHtml(t.label) }));
  sessions = sessions.map((x) => ({ ...x, id_tag: x.id_tag == null ? x.id_tag : escHtml(x.id_tag) }));
  tariffName = escHtml(tariffName);
  currency = escHtml(currency);
  period = { from: period.from, to: period.to, label: escHtml(period.label) };
  tenantName = escHtml(tenantName);
  logoUrl = logoUrl ? escHtml(logoUrl) : null;
  primaryColor = /^#[0-9a-fA-F]{3,8}$/.test(String(primaryColor)) ? primaryColor : "#1a365d";
  accentColor = /^#[0-9a-fA-F]{3,8}$/.test(String(accentColor)) ? accentColor : "#2d8a6e";
  const currencySymbol = currency === "EUR" ? "€" : currency;

  const tagLabelMap = new Map<string, string | null>();
  for (const t of userTags) tagLabelMap.set(t.tag.toUpperCase(), t.label);

  // Group sessions by tag
  const groups = new Map<string, any[]>();
  for (const s of sessions) {
    const key = (s.id_tag || "—").toUpperCase();
    const arr = groups.get(key) ?? [];
    arr.push(s);
    groups.set(key, arr);
  }

  const renderSessionRow = (s: any, i: number) => {
    const startDate = new Date(s.start_time);
    const endDate = s.stop_time ? new Date(s.stop_time) : null;
    const duration = endDate ? Math.round((endDate.getTime() - startDate.getTime()) / 60000) : 0;
    const durationStr = duration > 60 ? `${Math.floor(duration / 60)}h ${duration % 60}min` : `${duration}min`;
    const idleMinutes = Math.max(0, duration - idleFeeGraceMinutes);
    const sessionIdleFee = idleFeePerMinute > 0 && idleMinutes > 0 ? idleMinutes * idleFeePerMinute : 0;
    const energyNet = (s.energy_kwh || 0) * pricePerKwh;
    const net = energyNet + sessionIdleFee;
    const gross = net * (1 + taxRatePercent / 100);
    const bg = i % 2 === 0 ? "#ffffff" : "#f8fafc";
    return `<tr>
      <td style="padding:8px 12px;font-size:12px;color:#334155;border-bottom:1px solid #f1f5f9;background:${bg}">${startDate.toLocaleDateString("de-DE")} ${startDate.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</td>
      <td style="padding:8px 12px;font-size:12px;color:#334155;border-bottom:1px solid #f1f5f9;background:${bg}">${durationStr}</td>
      <td style="padding:8px 12px;font-size:12px;color:#334155;border-bottom:1px solid #f1f5f9;background:${bg};text-align:right">${formatDE(s.energy_kwh)} kWh</td>
      <td style="padding:8px 12px;font-size:12px;color:${sessionIdleFee > 0 ? '#dc2626' : '#94a3b8'};border-bottom:1px solid #f1f5f9;background:${bg};text-align:right">${sessionIdleFee > 0 ? formatDE(sessionIdleFee) + ' ' + currencySymbol : '—'}</td>
      <td style="padding:8px 12px;font-size:12px;color:#334155;border-bottom:1px solid #f1f5f9;background:${bg};text-align:right">${formatDE(net)} ${currencySymbol}</td>
      <td style="padding:8px 12px;font-size:12px;color:#334155;border-bottom:1px solid #f1f5f9;background:${bg};text-align:right;font-weight:600">${formatDE(gross)} ${currencySymbol}</td>
    </tr>`;
  };

  const tagGroupsHtml = Array.from(groups.entries()).map(([tagKey, sess]) => {
    const label = tagLabelMap.get(tagKey);
    const header = label ? `${tagKey} · ${label}` : tagKey;
    const rows = sess.map((s, i) => renderSessionRow(s, i)).join("");
    return `<div style="margin-bottom:16px;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden">
      <div style="padding:8px 12px;background:#f1f5f9;font-size:12px;color:#1e293b">
        <strong style="font-family:ui-monospace,monospace">${tagKey}</strong>${label ? `<span style="color:#64748b"> · ${label}</span>` : ""}
        <span style="float:right;color:#64748b">${sess.length} Vorgang/Vorgänge</span>
      </div>
      <table style="width:100%;border-collapse:collapse">
        <thead>
          <tr>
            <th style="padding:6px 12px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Zeitpunkt</th>
            <th style="padding:6px 12px;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Dauer</th>
            <th style="padding:6px 12px;text-align:right;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Energie</th>
            <th style="padding:6px 12px;text-align:right;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Blockiergeb.</th>
            <th style="padding:6px 12px;text-align:right;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Netto</th>
            <th style="padding:6px 12px;text-align:right;font-size:10px;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;background:#fafbfc;border-bottom:1px solid #e2e8f0">Brutto</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  }).join("");

  const tagsListHtml = userTags.length
    ? userTags.map(t => `<span style="display:inline-block;background:#f1f5f9;border:1px solid #e2e8f0;border-radius:6px;padding:2px 8px;margin:2px 4px 2px 0;font-size:11px"><span style="font-family:ui-monospace,monospace;font-weight:600">${t.tag}</span>${t.label ? `<span style="color:#64748b"> · ${t.label}</span>` : ""}</span>`).join("")
    : `<span style="font-size:12px;color:#94a3b8">—</span>`;

  const logoImgTag = logoUrl
    ? `<img src="${logoUrl}" alt="Logo" style="max-height:52px;max-width:160px;object-fit:contain;border-radius:6px" />`
    : "";


  const colCount = idleFeePerMinute > 0 ? 6 : 5;

  return `<!DOCTYPE html>
<html lang="de">
<head><meta charset="UTF-8"/><title>Laderechnung ${invoiceNumber}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; margin: 0; padding: 0; background: #f8fafc; }
  .container { max-width: 700px; margin: 0 auto; padding: 32px; background: #fff; }
</style>
</head>
<body>
<div class="container">

  <!-- Header -->
  <table style="width:100%;background:linear-gradient(135deg,${primaryColor} 0%,${accentColor} 100%);border-radius:12px;margin-bottom:24px;border-spacing:0">
    <tr>
      <td style="padding:24px 28px;vertical-align:middle">
        <div style="font-size:20px;font-weight:700;color:white;margin-bottom:4px">Laderechnung</div>
        <div style="font-size:13px;color:rgba(255,255,255,0.8)">${period.label}</div>
      </td>
      ${logoImgTag ? `<td style="padding:24px 28px;vertical-align:middle;text-align:right">${logoImgTag}</td>` : ""}
    </tr>
  </table>

  <!-- Invoice Meta -->
  <table style="width:100%;margin-bottom:24px;border-spacing:0">
    <tr>
      <td style="vertical-align:top;width:50%">
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-bottom:4px">Rechnungsnummer</div>
        <div style="font-size:14px;font-weight:600">${invoiceNumber}</div>
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-top:12px;margin-bottom:4px">Rechnungsdatum</div>
        <div style="font-size:13px">${formatDateDE(invoiceDate)}</div>
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-top:12px;margin-bottom:4px">Zeitraum</div>
        <div style="font-size:13px">${formatDateDE(period.from)} – ${formatDateDE(period.to)}</div>
      </td>
      <td style="vertical-align:top;width:50%">
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-bottom:4px">Kunde</div>
        <div style="font-size:14px;font-weight:600">${userName}</div>
        <div style="font-size:13px;color:#64748b">${userEmail}</div>
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-top:12px;margin-bottom:4px">RFID-Tags</div>
        <div>${tagsListHtml}</div>
        <div style="font-size:11px;text-transform:uppercase;color:#94a3b8;letter-spacing:0.5px;margin-top:12px;margin-bottom:4px">Tarif</div>
        <div style="font-size:13px">${tariffName} (${formatDE(pricePerKwh, 4)} ${currencySymbol}/kWh)</div>
      </td>
    </tr>
  </table>

  <!-- Sessions grouped by Tag -->
  <div style="margin-bottom:24px">
    <div style="font-size:15px;font-weight:700;color:#1e293b;margin-bottom:12px">Ladevorgänge (gruppiert nach Tag)</div>
    ${tagGroupsHtml || '<div style="font-size:12px;color:#94a3b8">Keine Ladevorgänge verknüpft.</div>'}
  </div>


  <!-- Totals with MwSt -->
  <table style="width:100%;margin-bottom:24px;border-collapse:collapse">
    ${baseFee > 0 ? `<tr><td style="padding:6px 12px;font-size:13px">Grundgebühr</td><td style="padding:6px 12px;font-size:13px;text-align:right">${formatDE(baseFee)} ${currencySymbol}</td></tr>` : ""}
    ${totalIdleFee > 0 ? `<tr><td style="padding:6px 12px;font-size:13px;color:#dc2626">Blockiergebühr</td><td style="padding:6px 12px;font-size:13px;text-align:right;color:#dc2626">${formatDE(totalIdleFee)} ${currencySymbol}</td></tr>` : ""}
    <tr style="border-top:1px solid #e2e8f0"><td style="padding:8px 12px;font-size:14px;font-weight:600">Nettobetrag</td><td style="padding:8px 12px;font-size:14px;text-align:right;font-weight:600">${formatDE(netAmount)} ${currencySymbol}</td></tr>
    <tr><td style="padding:6px 12px;font-size:13px;color:#64748b">MwSt (${formatDE(taxRatePercent, 0)} %)</td><td style="padding:6px 12px;font-size:13px;text-align:right;color:#64748b">${formatDE(taxAmount)} ${currencySymbol}</td></tr>
    <tr style="border-top:2px solid #3b82f6;background:#f0f9ff"><td style="padding:12px;font-size:16px;font-weight:700;color:#1e40af">Gesamtbetrag (brutto)</td><td style="padding:12px;font-size:16px;text-align:right;font-weight:700;color:#1e40af">${formatDE(totalAmount)} ${currencySymbol}</td></tr>
  </table>

  <!-- Footer -->
  <div style="border-top:1px solid #e2e8f0;padding-top:16px;margin-top:32px;text-align:center">
    <div style="font-size:11px;color:#94a3b8">
      ${tenantName} · Laderechnung ${invoiceNumber} · Rechnungsdatum ${formatDateDE(invoiceDate)}
    </div>
  </div>

</div>
</body>
</html>`;
}

/**
 * Re-send (or first-send) a single, already-issued invoice by ID.
 * Updates email_sent_at + email_send_count on success.
 */
async function sendInvoiceById(
  supabase: any,
  resend: any,
  invoiceId: string,
  opts: { allowDraft?: boolean } = {},
): Promise<{ ok: boolean; error?: string; skipped?: string }> {
  const { data: invoice, error: invErr } = await supabase
    .from("charging_invoices").select("*").eq("id", invoiceId).maybeSingle();
  if (invErr) return { ok: false, error: invErr.message };
  if (!invoice) return { ok: false, error: "Rechnung nicht gefunden" };
  if (!opts.allowDraft && invoice.status !== "issued") {
    return { ok: false, skipped: "Nur ausgestellte Rechnungen können versendet werden." };
  }

  const { data: tenant } = await supabase
    .from("tenants").select("name, logo_url, branding").eq("id", invoice.tenant_id).maybeSingle();
  const tenantName = tenant?.name || "";
  const logoUrl = tenant?.logo_url || null;
  const branding = (tenant?.branding as Record<string, string>) || {};
  const primaryColor = branding.primaryColor || "#1e293b";
  const accentColor = branding.accentColor || "#334155";

  const { data: user } = await supabase
    .from("charging_users").select("*").eq("id", invoice.user_id).maybeSingle();
  if (!user?.email) return { ok: false, error: "Empfänger hat keine E-Mail-Adresse" };

  const { data: links } = await supabase
    .from("charging_invoice_sessions").select("charging_sessions(*)").eq("invoice_id", invoiceId);
  const sessions = (links ?? []).map((l: any) => l.charging_sessions).filter(Boolean)
    .sort((a: any, b: any) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());

  let tariff: any = null;
  if (invoice.tariff_id) {
    const { data } = await supabase.from("charging_tariffs").select("*").eq("id", invoice.tariff_id).maybeSingle();
    tariff = data;
  }
  const pricePerKwh = tariff?.price_per_kwh ?? 0;
  const baseFee = tariff?.base_fee ?? 0;
  const idleFeePerMinute = tariff?.idle_fee_per_minute ?? 0;
  const idleFeeGraceMinutes = tariff?.idle_fee_grace_minutes ?? 60;
  const taxRatePercent = invoice.tax_rate_percent ?? tariff?.tax_rate_percent ?? 19;
  const currency = invoice.currency ?? "EUR";
  const tariffName = tariff?.name ?? "Standard";

  const { data: tagsData } = await supabase
    .from("charging_user_rfid_tags").select("tag, label").eq("user_id", invoice.user_id);
  const userTagsForInvoice: { tag: string; label: string | null }[] = (tagsData ?? []).map((t: any) => ({ tag: t.tag, label: t.label ?? null }));
  if (user.rfid_tag && !userTagsForInvoice.some(x => x.tag.toUpperCase() === user.rfid_tag.toUpperCase())) {
    userTagsForInvoice.push({ tag: user.rfid_tag, label: user.rfid_label ?? null });
  }

  const monthNames = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
  const pFrom = invoice.period_start || invoice.invoice_date;
  const pTo = invoice.period_end || invoice.invoice_date;
  const dd = new Date(pFrom);
  const period = { from: pFrom, to: pTo, label: `${monthNames[dd.getMonth()]} ${dd.getFullYear()}` };

  const htmlContent = buildInvoiceHTML(
    invoice.invoice_number ?? "—", user.name, user.email, userTagsForInvoice, sessions,
    tariffName, pricePerKwh, baseFee, idleFeePerMinute, idleFeeGraceMinutes, currency,
    invoice.net_amount ?? 0, invoice.tax_amount ?? 0, invoice.total_amount ?? 0, taxRatePercent,
    invoice.total_energy_kwh ?? 0, invoice.idle_fee_amount ?? 0, period, tenantName, logoUrl,
    primaryColor, accentColor, invoice.invoice_date ?? new Date().toISOString().split("T")[0],
  );

  let downloadUrl = "";
  try {
    const storagePath = `${invoice.tenant_id}/${(invoice.invoice_number ?? invoiceId).replace(/[^a-zA-Z0-9-]/g, "_")}.html`;
    const htmlBlob = new Blob([htmlContent], { type: "text/html" });
    await supabase.storage.from("charging-invoices").upload(storagePath, htmlBlob, { contentType: "text/html", upsert: true });
    const { data: signedData } = await supabase.storage.from("charging-invoices").createSignedUrl(storagePath, 60 * 60 * 24 * 30);
    if (signedData?.signedUrl) downloadUrl = signedData.signedUrl;
    await supabase.from("charging_invoices").update({ pdf_storage_path: storagePath }).eq("id", invoiceId);
  } catch { /* non-fatal */ }

  const downloadSection = downloadUrl
    ? `<div style="text-align:center;margin:24px 0"><a href="${downloadUrl}" target="_blank" style="display:inline-block;padding:12px 28px;background:linear-gradient(135deg,${primaryColor},${accentColor});color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600">📥 Rechnung herunterladen</a><div style="font-size:11px;color:#94a3b8;margin-top:8px">Der Download-Link ist 30 Tage gültig.</div></div>`
    : "";
  let emailHtml = htmlContent.replace("<!-- Footer -->", `${downloadSection}\n  <!-- Footer -->`);

  try {
    const ocmfSecret = Deno.env.get("OCMF_DOWNLOAD_SECRET") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const sessionsWithOcmf = sessions.filter((s: any) => s.ocmf_payload);
    if (sessionsWithOcmf.length > 0 && ocmfSecret && supabaseUrl) {
      const items: string[] = [];
      for (const s of sessionsWithOcmf) {
        const tok = await ocmfDownloadToken(s.id, ocmfSecret);
        const url = `${supabaseUrl}/functions/v1/public-ocmf-download?session=${encodeURIComponent(s.id)}&token=${tok}`;
        const dateLabel = s.start_time ? new Date(s.start_time).toLocaleDateString("de-DE") : "";
        const tx = s.transaction_id ?? s.id.substring(0, 8);
        items.push(`<li style="margin:4px 0"><a href="${url}" style="color:${primaryColor};text-decoration:underline">Transaktion ${tx} (${dateLabel})</a></li>`);
      }
      const eichrechtSection = `<div style="margin:24px 0;padding:16px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc"><div style="font-size:14px;font-weight:600;margin-bottom:8px;color:#0f172a">🛡️ Eichrechtskonforme Transparenz-Belege (OCMF)</div><div style="font-size:12px;color:#475569;margin-bottom:8px">Für jede Ladesitzung können Sie hier den signierten Messbeleg herunterladen und mit der Transparenzsoftware der S.A.F.E. e. V. prüfen:</div><ul style="font-size:12px;color:#1e293b;padding-left:18px;margin:0">${items.join("")}</ul></div>`;
      emailHtml = emailHtml.replace("<!-- Footer -->", `${eichrechtSection}\n  <!-- Footer -->`);
    }
  } catch { /* non-fatal */ }

  try {
    await resend.emails.send({
      from: resendFrom(tenantName || "Ladeinfrastruktur"),
      to: [user.email],
      subject: `Laderechnung ${invoice.invoice_number ?? ""} – ${period.label}`,
      html: emailHtml,
    });
  } catch (e: any) {
    return { ok: false, error: e.message };
  }

  await supabase.from("charging_invoices").update({
    email_sent_at: new Date().toISOString(),
    email_send_count: (invoice.email_send_count ?? 0) + 1,
  }).eq("id", invoiceId);

  return { ok: true };
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendKey = Deno.env.get("RESEND_API_KEY");

    const supabase = createClient(supabaseUrl, serviceKey);
    const resend = resendKey ? new Resend(resendKey) : null;

    // Parse request body
    let tenantFilter: string | null = null;
    let periodOverride: { from: string; to: string; label: string } | null = null;
    let mode: "generate" | "send" | "both" | "send-selected" = "both";
    let invoiceIdsToSend: string[] = [];
    let allowDraftSend = false;

    try {
      const body = await req.json();
      if (body.tenant_id) tenantFilter = body.tenant_id;
      if (body.period_start && body.period_end) {
        const from = body.period_start;
        const to = body.period_end;
        const monthNames = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
        const d = new Date(from);
        const label = `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
        periodOverride = { from, to, label };
      }
      if (body.mode) mode = body.mode;
      if (Array.isArray(body.invoice_ids)) invoiceIdsToSend = body.invoice_ids.filter((x: any) => typeof x === "string");
      if (body.allow_draft === true) allowDraftSend = true;
    } catch { /* no body = cron run */ }

    // Users act only on tenants they administer; untargeted runs are cron-only.
    const caller = await resolveCaller(req, supabase);
    const deny = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (!caller) return deny(401, "Unauthorized");
    if (!caller.internal) {
      if (mode === "send-selected") {
        const { data: invRows } = await supabase.from("charging_invoices").select("id, tenant_id").in("id", invoiceIdsToSend);
        if ((invRows ?? []).length !== new Set(invoiceIdsToSend).size) return deny(403, "Forbidden");
        for (const r of invRows ?? []) {
          if (!(await canAdminTenant(supabase, caller, (r as any).tenant_id))) return deny(403, "Forbidden");
        }
      } else if (!tenantFilter || !(await canAdminTenant(supabase, caller, tenantFilter))) {
        return deny(403, "Forbidden");
      }
    }

    // ============ NEW: send-selected mode (per-invoice) ============
    if (mode === "send-selected") {
      if (!resend) {
        return new Response(JSON.stringify({ error: "RESEND_API_KEY nicht konfiguriert" }), {
          status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      if (invoiceIdsToSend.length === 0) {
        return new Response(JSON.stringify({ error: "invoice_ids fehlen" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const sendResults: { invoice_id: string; ok: boolean; error?: string; skipped?: string }[] = [];
      let sentCount = 0;
      for (const id of invoiceIdsToSend) {
        const r = await sendInvoiceById(supabase, resend, id, { allowDraft: allowDraftSend });
        if (r.ok) sentCount++;
        sendResults.push({ invoice_id: id, ...r });
      }
      return new Response(JSON.stringify({ success: true, sent: sentCount, results: sendResults }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const period = periodOverride || getLastMonth();

    // Tenants, für die Ladeinfrastruktur nach der Rechteberechnung sichtbar ist
    // (Paket, Ladepunkt-Einheit oder Einzelfreischaltung) – nicht mehr der Modulschalter.
    const { data: moduleTenants, error: tmErr } = await supabase.rpc("tenants_with_module", { p_module: "ev_charging" });
    const tenantModules = ((moduleTenants ?? []) as { tenant_id: string }[])
      .filter((r) => !tenantFilter || r.tenant_id === tenantFilter);
    if (tmErr) throw tmErr;

    const tenantIds = (tenantModules ?? []).map((tm: any) => tm.tenant_id);
    if (tenantIds.length === 0) {
      return new Response(JSON.stringify({ message: "No tenants with ev_charging module" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: { tenant_id: string; invoices_created: number; created_invoice_ids: string[]; emails_sent: number; errors: string[] }[] = [];


    for (const tenantId of tenantIds) {
      const tenantResult = { tenant_id: tenantId, invoices_created: 0, created_invoice_ids: [] as string[], emails_sent: 0, errors: [] as string[] };

      try {
        // Get tenant info
        const { data: tenant } = await supabase.from("tenants").select("name, logo_url, branding").eq("id", tenantId).single();
        const tenantName = tenant?.name || "";
        const logoUrl = tenant?.logo_url || null;
        const branding = (tenant?.branding as Record<string, string>) || {};
        const primaryColor = branding.primaryColor || "#1e293b";
        const accentColor = branding.accentColor || "#334155";

        // Get ALL tariffs for this tenant (for resolution)
        const { data: allTariffs } = await supabase
          .from("charging_tariffs")
          .select("*")
          .eq("tenant_id", tenantId);

        // Get all completed sessions for this tenant in the period
        const { data: sessions } = await supabase
          .from("charging_sessions")
          .select("*")
          .eq("tenant_id", tenantId)
          .eq("status", "completed")
          // Ladevorgänge aus Modbus sind Information und werden nie abgerechnet.
          .eq("source", "ocpp")
          .gte("start_time", period.from + "T00:00:00Z")
          .lte("start_time", period.to + "T23:59:59Z")
          .order("start_time", { ascending: true });

        if (!sessions || sessions.length === 0) continue;

        // Get charging users + groups
        const { data: chargingUsers } = await supabase
          .from("charging_users")
          .select("*")
          .eq("tenant_id", tenantId)
          .eq("status", "active");

        const { data: chargingGroups } = await supabase
          .from("charging_user_groups")
          .select("*")
          .eq("tenant_id", tenantId);

        if (!chargingUsers || chargingUsers.length === 0) continue;

        // Build lookup maps
        const userByRfid = new Map<string, any>();
        const userByAppTag = new Map<string, any>();
        for (const cu of chargingUsers) {
          if (cu.rfid_tag) userByRfid.set(cu.rfid_tag.toUpperCase(), cu);
          if (cu.app_tag) userByAppTag.set(cu.app_tag, cu);
        }
        // Multi-Tag-Tabelle einbeziehen (inkl. Label)
        const { data: extraTags } = await supabase
          .from("charging_user_rfid_tags")
          .select("tag, label, user_id")
          .eq("tenant_id", tenantId);
        const usersById = new Map(chargingUsers.map((u: any) => [u.id, u]));
        const tagsByUserId = new Map<string, { tag: string; label: string | null }[]>();
        // legacy single tag
        for (const cu of chargingUsers) {
          if (cu.rfid_tag) {
            const arr = tagsByUserId.get(cu.id) ?? [];
            arr.push({ tag: cu.rfid_tag, label: cu.rfid_label ?? null });
            tagsByUserId.set(cu.id, arr);
          }
        }
        for (const t of (extraTags ?? [])) {
          const u = usersById.get((t as any).user_id);
          if (u && (t as any).tag) {
            userByRfid.set(((t as any).tag as string).toUpperCase(), u);
            const arr = tagsByUserId.get((t as any).user_id) ?? [];
            // avoid duplicates
            if (!arr.some(x => x.tag.toUpperCase() === ((t as any).tag as string).toUpperCase())) {
              arr.push({ tag: (t as any).tag, label: (t as any).label ?? null });
            }
            tagsByUserId.set((t as any).user_id, arr);
          }
        }

        const groupById = new Map<string, any>();
        for (const g of (chargingGroups || [])) groupById.set(g.id, g);

        // Mitglieder von Rechnungsgruppen ermitteln – diese werden über
        // send-charging-group-invoices als Sammelrechnung abgerechnet und dürfen
        // hier NICHT zusätzlich eine Einzelrechnung erhalten.
        const { data: billingGroupMembers } = await supabase
          .from("charging_billing_group_members")
          .select("user_id")
          .eq("tenant_id", tenantId);
        const billingGroupUserIds = new Set<string>(
          (billingGroupMembers ?? []).map((m: any) => m.user_id).filter(Boolean)
        );

        // Group sessions by charging user
        const userSessions = new Map<string, { user: any; sessions: any[] }>();
        for (const session of sessions) {
          const idTag = session.id_tag;
          if (!idTag) continue;
          const chargingUser = userByRfid.get(idTag.toUpperCase()) || userByAppTag.get(idTag);
          if (!chargingUser) continue;
          // Mitglieder einer Rechnungsgruppe überspringen (Sammelrechnung)
          if (billingGroupUserIds.has(chargingUser.id)) continue;

          if (!userSessions.has(chargingUser.id)) {
            userSessions.set(chargingUser.id, { user: chargingUser, sessions: [] });
          }
          userSessions.get(chargingUser.id)!.sessions.push(session);
        }


        const invoiceDate = new Date().toISOString().split("T")[0];
        const invoiceYear = new Date().getFullYear();

        for (const [userId, { user, sessions: userSessionList }] of userSessions) {
          try {
            // Check if invoice already exists for this user/period
            const { data: existingInvoices } = await supabase
              .from("charging_invoices")
              .select("id")
              .eq("tenant_id", tenantId)
              .eq("user_id", userId)
              .eq("period_start", period.from)
              .eq("period_end", period.to)
              .limit(1);

            const invoiceExists = existingInvoices && existingInvoices.length > 0;

            if (mode === "generate" || mode === "both") {
              if (invoiceExists) continue; // Skip if already created

              // Resolve tariff for this user
              const group = user.group_id ? groupById.get(user.group_id) : null;
              const tariff = resolveTariff(user, group, allTariffs || []);
              const pricePerKwh = tariff?.price_per_kwh ?? 0;
              const baseFee = tariff?.base_fee ?? 0;
              const idleFeePerMinute = tariff?.idle_fee_per_minute ?? 0;
              const idleFeeGraceMinutes = tariff?.idle_fee_grace_minutes ?? 60;
              const taxRatePercent = tariff?.tax_rate_percent ?? 19;
              const currency = tariff?.currency ?? "EUR";

              const totalEnergy = userSessionList.reduce((sum: number, s: any) => sum + (s.energy_kwh || 0), 0);
              const totalIdleFee = idleFeePerMinute > 0 ? userSessionList.reduce((sum: number, s: any) => {
                if (!s.stop_time) return sum;
                const duration = Math.round((new Date(s.stop_time).getTime() - new Date(s.start_time).getTime()) / 60000);
                const idleMinutes = Math.max(0, duration - idleFeeGraceMinutes);
                return sum + idleMinutes * idleFeePerMinute;
              }, 0) : 0;

              const netAmount = totalEnergy * pricePerKwh + baseFee + totalIdleFee;
              const taxAmount = Math.round(netAmount * taxRatePercent / 100 * 100) / 100;
              const totalAmount = Math.round((netAmount + taxAmount) * 100) / 100;

              // Get atomic invoice number
              const { data: invNumResult } = await supabase.rpc("next_charging_invoice_number", {
                p_tenant_id: tenantId,
                p_year: invoiceYear,
              });
              const invoiceNumber = invNumResult || `EV-${invoiceYear}-????`;

              // Create invoice
              const { data: newInvoice, error: invErr } = await supabase.from("charging_invoices").insert({
                tenant_id: tenantId,
                user_id: userId,
                session_id: userSessionList[0].id, // backwards compat
                tariff_id: tariff?.id ?? null,
                total_energy_kwh: totalEnergy,
                net_amount: netAmount,
                tax_amount: taxAmount,
                tax_rate_percent: taxRatePercent,
                total_amount: totalAmount,
                idle_fee_amount: totalIdleFee,
                currency,
                status: "draft",
                invoice_number: invoiceNumber,
                invoice_date: invoiceDate,
                period_start: period.from,
                period_end: period.to,
              }).select("id").single();

              if (invErr) {
                tenantResult.errors.push(`Invoice creation failed for user ${user.name}: ${invErr.message}`);
                continue;
              }

              // Link sessions (n:m)
              if (newInvoice) {
                const links = userSessionList.map((s: any) => ({
                  invoice_id: newInvoice.id,
                  session_id: s.id,
                }));
                await supabase.from("charging_invoice_sessions").insert(links);
              }

              tenantResult.invoices_created++;
              if (newInvoice?.id) tenantResult.created_invoice_ids.push(newInvoice.id);
            }

            // Send email — NEW gating: only issued + not yet sent
            if ((mode === "send" || mode === "both") && user.email && resend) {
              // Re-fetch the invoice (always — we need status + email_sent_at to gate)
              let invoiceData: any;
              {
                const { data } = await supabase
                  .from("charging_invoices")
                  .select("*")
                  .eq("tenant_id", tenantId)
                  .eq("user_id", userId)
                  .eq("period_start", period.from)
                  .eq("period_end", period.to)
                  .maybeSingle();
                invoiceData = data;
              }
              // Skip drafts and already-sent invoices in the bulk path
              if (!invoiceData || invoiceData.status !== "issued" || invoiceData.email_sent_at) {
                continue;
              }


              const group = user.group_id ? groupById.get(user.group_id) : null;
              const tariff = resolveTariff(user, group, allTariffs || []);
              const pricePerKwh = tariff?.price_per_kwh ?? 0;
              const baseFee = tariff?.base_fee ?? 0;
              const idleFeePerMinute = tariff?.idle_fee_per_minute ?? 0;
              const idleFeeGraceMinutes = tariff?.idle_fee_grace_minutes ?? 60;
              const taxRatePercent = tariff?.tax_rate_percent ?? 19;
              const currency = tariff?.currency ?? "EUR";
              const tariffName = tariff?.name ?? "Standard";

              const totalEnergy = userSessionList.reduce((sum: number, s: any) => sum + (s.energy_kwh || 0), 0);
              const totalIdleFee = idleFeePerMinute > 0 ? userSessionList.reduce((sum: number, s: any) => {
                if (!s.stop_time) return sum;
                const duration = Math.round((new Date(s.stop_time).getTime() - new Date(s.start_time).getTime()) / 60000);
                const idleMinutes = Math.max(0, duration - idleFeeGraceMinutes);
                return sum + idleMinutes * idleFeePerMinute;
              }, 0) : 0;

              const netAmount = invoiceData?.net_amount ?? (totalEnergy * pricePerKwh + baseFee + totalIdleFee);
              const taxAmount = invoiceData?.tax_amount ?? Math.round(netAmount * taxRatePercent / 100 * 100) / 100;
              const totalAmount = invoiceData?.total_amount ?? Math.round((netAmount + taxAmount) * 100) / 100;
              const invoiceNumber = invoiceData?.invoice_number ?? "—";

              const userTagsForInvoice = tagsByUserId.get(userId) ?? [];
              const htmlContent = buildInvoiceHTML(
                invoiceNumber, user.name, user.email, userTagsForInvoice, userSessionList,
                tariffName, pricePerKwh, baseFee, idleFeePerMinute, idleFeeGraceMinutes, currency,
                netAmount, taxAmount, totalAmount, taxRatePercent,
                totalEnergy, totalIdleFee, period, tenantName, logoUrl,
                primaryColor, accentColor, invoiceData?.invoice_date ?? invoiceDate,
              );


              // Upload invoice HTML to storage and get signed download URL
              let downloadUrl = "";
              try {
                const storagePath = `${tenantId}/${invoiceNumber.replace(/[^a-zA-Z0-9-]/g, "_")}.html`;
                const htmlBlob = new Blob([htmlContent], { type: "text/html" });
                await supabase.storage.from("charging-invoices").upload(storagePath, htmlBlob, {
                  contentType: "text/html",
                  upsert: true,
                });

                const { data: signedData } = await supabase.storage
                  .from("charging-invoices")
                  .createSignedUrl(storagePath, 60 * 60 * 24 * 30); // 30 days

                if (signedData?.signedUrl) {
                  downloadUrl = signedData.signedUrl;
                }

                // Update invoice record with storage path
                const invoiceId = invoiceData?.id;
                if (invoiceId) {
                  await supabase.from("charging_invoices").update({ pdf_storage_path: storagePath }).eq("id", invoiceId);
                }
              } catch (storageErr: any) {
                tenantResult.errors.push(`Storage upload for ${user.name} failed: ${storageErr.message}`);
              }

              // Build email with download link
              const downloadSection = downloadUrl
                ? `<div style="text-align:center;margin:24px 0">
                    <a href="${downloadUrl}" target="_blank" style="display:inline-block;padding:12px 28px;background:linear-gradient(135deg,${primaryColor},${accentColor});color:#ffffff;text-decoration:none;border-radius:8px;font-size:14px;font-weight:600">
                      📥 Rechnung herunterladen
                    </a>
                    <div style="font-size:11px;color:#94a3b8;margin-top:8px">Der Download-Link ist 30 Tage gültig.</div>
                  </div>`
                : "";

              // Insert download section before footer
              const emailHtml = htmlContent.replace(
                '<!-- Footer -->',
                `${downloadSection}\n  <!-- Footer -->`
              );

              // K1 Eichrecht: pro Session OCMF-Download-Link (public, token-signiert)
              let eichrechtSection = "";
              try {
                const ocmfSecret = Deno.env.get("OCMF_DOWNLOAD_SECRET") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
                const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
                const sessionsWithOcmf = userSessionList.filter((s: any) => s.ocmf_payload);
                if (sessionsWithOcmf.length > 0 && ocmfSecret && supabaseUrl) {
                  const items: string[] = [];
                  for (const s of sessionsWithOcmf) {
                    const tok = await ocmfDownloadToken(s.id, ocmfSecret);
                    const url = `${supabaseUrl}/functions/v1/public-ocmf-download?session=${encodeURIComponent(s.id)}&token=${tok}`;
                    const dateLabel = s.start_time ? new Date(s.start_time).toLocaleDateString("de-DE") : "";
                    const tx = s.transaction_id ?? s.id.substring(0, 8);
                    items.push(
                      `<li style="margin:4px 0"><a href="${url}" style="color:${primaryColor};text-decoration:underline">Transaktion ${tx} (${dateLabel})</a></li>`,
                    );
                  }
                  eichrechtSection = `<div style="margin:24px 0;padding:16px;border:1px solid #e2e8f0;border-radius:8px;background:#f8fafc">
                    <div style="font-size:14px;font-weight:600;margin-bottom:8px;color:#0f172a">🛡️ Eichrechtskonforme Transparenz-Belege (OCMF)</div>
                    <div style="font-size:12px;color:#475569;margin-bottom:8px">Für jede Ladesitzung können Sie hier den signierten Messbeleg herunterladen und mit der Transparenzsoftware der S.A.F.E. e. V. prüfen:</div>
                    <ul style="font-size:12px;color:#1e293b;padding-left:18px;margin:0">${items.join("")}</ul>
                  </div>`;
                }
              } catch (ocmfErr: any) {
                console.warn("[send-charging-invoices] OCMF section failed:", ocmfErr.message);
              }

              const emailHtmlFinal = (downloadSection || eichrechtSection)
                ? emailHtml.replace("<!-- Footer -->", `${eichrechtSection}\n  <!-- Footer -->`)
                : emailHtml;

              try {
                await resend.emails.send({
                  from: resendFrom(tenantName || "Ladeinfrastruktur"),
                  to: [user.email],
                  subject: `Laderechnung ${invoiceNumber} – ${period.label}`,
                  html: emailHtmlFinal,
                });
                tenantResult.emails_sent++;
                if (invoiceData?.id) {
                  await supabase.from("charging_invoices").update({
                    email_sent_at: new Date().toISOString(),
                    email_send_count: (invoiceData.email_send_count ?? 0) + 1,
                  }).eq("id", invoiceData.id);
                }
              } catch (emailErr: any) {
                tenantResult.errors.push(`Email to ${user.email} failed: ${emailErr.message}`);
              }
            }
          } catch (userErr: any) {
            tenantResult.errors.push(`Error for user ${user?.name}: ${userErr.message}`);
          }
        }
      } catch (tenantErr: any) {
        tenantResult.errors.push(`Tenant error: ${tenantErr.message}`);
      }

      results.push(tenantResult);
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
