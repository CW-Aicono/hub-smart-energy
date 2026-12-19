// Stillgelegt (v1.72.0, Rechte nur noch aus Paketen): Module werden nicht mehr einzeln geschaltet.
// Rechte entstehen aus Paketbuchungen; Einzelfreischaltungen setzt nur das AICONO Portal
// über die Datenbankfunktion set_tenant_module_grant (mit Begründung und Protokoll).
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";

Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return new Response(
    JSON.stringify({ success: false, error: "Diese Funktion wurde stillgelegt. Rechte ergeben sich aus den gebuchten Paketen." }),
    { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});
