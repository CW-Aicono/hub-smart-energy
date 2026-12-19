import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
const schema = z.object({ tenant_id: z.string().uuid(), product_kind: z.enum(["module","package","unit"]), product_code: z.string().regex(/^[a-z0-9_]{2,64}$/), quantity: z.number().int().min(1).max(100000), cadence: z.enum(["once","monthly","quarterly","halfyearly","yearly"]), sale_price: z.number().finite().min(0).max(1000000), starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), payment_method: z.enum(["invoice","sepa"]), request_id: z.string().uuid(), price_reason: z.string().trim().max(500).optional(), term_months: z.number().int().min(1).max(240).nullable().optional(), auto_renew: z.boolean().optional(), discount_starts_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), discount_ends_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(), discount_after: z.enum(["continue","end"]).optional(), negotiated_once_total: z.number().finite().min(0).max(100000000).optional(), customer_discount_pct: z.number().finite().min(0).max(100).optional() });
const endSchema = z.object({ action: z.literal("end"), sale_id: z.string().uuid() });
Deno.serve(async req => {
  const json = (b: unknown, status=200) => new Response(JSON.stringify(b), { status, headers: { ...corsHeaders, "Content-Type":"application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error:"Method not allowed" },405);
  try {
    const url = Deno.env.get("SUPABASE_URL"); const key = Deno.env.get("SUPABASE_ANON_KEY"); const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key || !service) throw new Error("Konfiguration fehlt");
    const authorization = req.headers.get("Authorization") || "";
    const client = createClient(url,key,{global:{headers:{Authorization:authorization}}});
    const { data:{user} } = await client.auth.getUser(); if (!user) return json({error:"Nicht angemeldet"},401);
    const raw = await req.json().catch(() => ({}));
    const admin=createClient(url,service);

    // Kündigen: Vertrag beenden. Rechte enden mit ended_on (effective_tenant_modules); es wird kein Modul geschaltet.
    const end = endSchema.safeParse(raw);
    if (end.success) {
      const {data:sale}=await admin.from("license_sales").select("id,tenant_id,product_kind,product_code,partner_id").eq("id",end.data.sale_id).maybeSingle();
      if(!sale) return json({error:"Vertrag fehlt"},404);
      const {error:endError}=await client.rpc("end_license_sale",{p_sale:sale.id}); // prüft Berechtigung
      if(endError) return json({error:endError.message},400);
      return json({success:true,disabled:[]});
    }

    const parsed = schema.safeParse(raw); if (!parsed.success) return json({error:"Ungültige Verkaufsdaten"},400); const p=parsed.data;
    const {data: t,error:te}=await admin.from("tenants").select("partner_id").eq("id",p.tenant_id).is("deleted_at",null).single(); if(te||!t) return json({error:"Kunde fehlt"},404);
    const {data:portal}=await client.rpc("can_portal_write",{_uid:user.id,_area:"commercial"});
    const {data:partner}=t.partner_id ? await client.rpc("can_manage_partner_billing",{p_partner:t.partner_id}):{data:false};
    if(!portal&&!partner) return json({error:"Keine Berechtigung"},403);
    // Listenpreis = Endkundenpreis (VK/UVP), auch bei Partnerkunden; der Partner zahlt AICONO separat den EK.
    // Partnerrabatt nur für Partnerkunden: Prozent auf den VK, EK bleibt unverändert. Abweichung nur mit Begründung.
    const pct = p.customer_discount_pct ?? 0;
    // Einmalzahlung (außer Einrichtung) = Laufzeit × Monatspreis in einer Rechnung
    const onceTerm = p.cadence==="once" && p.product_code!=="setup";
    if(onceTerm && p.term_months==null) return json({error:"Einmalzahlung: bitte Laufzeit in Monaten angeben"},400);
    if(onceTerm && p.discount_after==="end") return json({error:"Einmalzahlung: Vertrag endet mit der Laufzeit – Rabatt bitte mit „weiterlaufen“ buchen"},400);
    let vk: number | null = null;
    if(p.product_kind==="package"){const {data:d}=await admin.from("pricing_packages").select("uvp").eq("code",p.product_code).maybeSingle(); if(d) vk=Number(d.uvp);}
    else if(p.product_kind==="unit"){const {data:u}=await admin.from("pricing_unit_prices").select("uvp,new_sale_uvp").eq("code",p.product_code).maybeSingle(); if(u) vk=Number(u.new_sale_uvp??u.uvp);}
    const listPrice = vk==null ? null : Math.round(vk*(1-pct/100)*100)/100;
    const individual = listPrice!=null && Math.abs(listPrice-p.sale_price)>0.004;
    if(individual && (p.price_reason??"").length<5) return json({error:"Abweichender Preis: Begründung (mind. 5 Zeichen) angeben"},400);
    const args={p_tenant:p.tenant_id,p_kind:p.product_kind,p_code:p.product_code,p_quantity:p.quantity,p_cadence:p.cadence,p_price:p.sale_price,p_start:p.starts_on,p_payment:p.payment_method,p_request:p.request_id};
    const {data:existing,error:preflightError}=await client.rpc("preflight_license_sale",args);
    if(preflightError)return json({error:preflightError.message},400);
    if(existing && p.negotiated_once_total === undefined)return json({id:existing});
    if(p.product_kind==="module") return json({error:"Neue Verkäufe nur als Paket"},400);
    let modules:string[]=[];
    if(p.product_kind==="package") {
      const {data:def}=await admin.from("pricing_packages").select("requires_package,requires_any_other").eq("code",p.product_code).eq("active",true).eq("always_active",false).single(); if(!def) return json({error:"Paket nicht buchbar"},400);
      const {data:mods,error}=await admin.from("pricing_package_modules").select("module_code").eq("package_code",p.product_code); if(error) throw error; modules=(mods||[]).map(x=>x.module_code);
    }
    if(p.product_kind === "unit" && p.product_code === "charge_point") modules=["ev_charging","adhoc_payment"];
    if(p.product_kind === "unit" && p.product_code === "extra_location") modules=["locations"];
    // Rechte entstehen allein aus der Buchung; kein Modulschalter wird gesetzt.
    // Wie bisher ergänzt eine Buchung durch das AICONO Portal das Partner-Portfolio, protokolliert.
    if(portal && t.partner_id && modules.length){
      const {data:have,error:haveError}=await admin.from("partner_modules").select("module_code").eq("partner_id",t.partner_id).in("module_code",modules);
      if(haveError) return json({error:"Partner-Portfolio: "+haveError.message},400);
      const missing=modules.filter(code=>!(have||[]).some(h=>h.module_code===code));
      if(missing.length){
        const {error:auditError}=await admin.from("audit_logs").insert({action:"partner_module.extend",entity_type:"partner_module",entity_label:missing.join(","),tenant_id:p.tenant_id,partner_id:t.partner_id,actor_user_id:user.id,actor_email:user.email,after:{modules:missing},metadata:{reason:"Paketbuchung durch AICONO Portal",product_code:p.product_code}});
        if(auditError) return json({error:"Protokoll: "+auditError.message},400);
        const {error:pErr}=await admin.from("partner_modules").upsert(missing.map(code=>({partner_id:t.partner_id,module_code:code,created_by:user.id})),{onConflict:"partner_id,module_code",ignoreDuplicates:true});
        if(pErr) return json({error:"Partner-Portfolio: "+pErr.message},400);
      }
    }
    if(p.negotiated_once_total !== undefined){
      if(!onceTerm || p.discount_starts_on || p.discount_ends_on || p.discount_after==="end") return json({error:"Gesamtpreis nur für Einmalzahlung ohne Rabattzeitraum"},400);
      const {data,error}=await client.rpc("finalize_license_sale_total",{p_tenant:p.tenant_id,p_kind:p.product_kind,p_code:p.product_code,p_quantity:p.quantity,p_price:p.sale_price,p_start:p.starts_on,p_payment:p.payment_method,p_request:p.request_id,p_total:p.negotiated_once_total,p_months:p.term_months,p_discount:pct,p_reason:p.price_reason});
      if(error) return json({error:error.message},400);
      return json({id:data});
    }
    const {data,error}=await client.rpc("finalize_license_sale_options",{...args,p_after:p.discount_after??"continue",p_discount:pct,p_discount_from:p.discount_starts_on??null,p_discount_to:p.discount_ends_on??null,p_reason:p.price_reason??null});
    if(error) return json({error:error.message},400);
    if(onceTerm){const {error:termError}=await client.rpc("set_license_sale_term",{p_sale:data,p_term_months:p.term_months,p_auto_renew:false}); if(termError) return json({error:"Einmalzahlung: "+termError.message},400); return json({id:data});}
    if(p.discount_after!=="end"&&(p.term_months!=null||p.auto_renew===false)){const {error:termError}=await client.rpc("set_license_sale_term",{p_sale:data,p_term_months:p.term_months??null,p_auto_renew:p.auto_renew??true}); if(termError) return json({id:data,warning:"Laufzeit nicht gespeichert: "+termError.message});}
    return json({id:data});
  } catch(e) { return json({error:(e as Error).message},500); }
});
