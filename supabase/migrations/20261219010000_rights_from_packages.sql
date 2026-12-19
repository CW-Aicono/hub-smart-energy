-- v1.72.0: Rechte nur noch aus Paketen.
-- Sichtbarkeit eines Moduls = Basis-Paket, gültige Paketbuchung, gültige Einheit oder Einzelfreischaltung.
-- Der Modulschalter (tenant_modules.is_enabled) zählt nicht mehr für die Sichtbarkeit; er bleibt für die Altabrechnung.
-- Wiederholbar: jede Anweisung darf mehrfach laufen.

-- [section:sources]
CREATE OR REPLACE FUNCTION public._tenant_module_sources(p_tenant uuid)
 RETURNS TABLE(module_code text, kind text, ref text, ended_on date, valid boolean)
 LANGUAGE sql STABLE SET search_path TO 'public'
AS $function$
  SELECT pm.module_code, 'base'::text, p.code, NULL::date, true
    FROM pricing_packages p JOIN pricing_package_modules pm ON pm.package_code=p.code WHERE p.always_active
  UNION ALL
  SELECT pm.module_code, 'booking'::text, b.package_code, NULL::date, true
    FROM tenant_package_bookings b JOIN pricing_package_modules pm ON pm.package_code=b.package_code
    WHERE b.tenant_id=p_tenant AND b.cancelled_at IS NULL
  UNION ALL
  SELECT pm.module_code, 'package'::text, s.product_code, s.ended_on,
         (s.ended_on IS NULL OR s.ended_on >= (now() AT TIME ZONE 'Europe/Berlin')::date)
    FROM license_sales s JOIN pricing_package_modules pm ON pm.package_code=s.product_code
    WHERE s.tenant_id=p_tenant AND s.product_kind='package'
  UNION ALL
  SELECT u.code, 'unit'::text, s.product_code, s.ended_on,
         (s.ended_on IS NULL OR s.ended_on >= (now() AT TIME ZONE 'Europe/Berlin')::date)
    FROM license_sales s CROSS JOIN LATERAL unnest(CASE s.product_code
           WHEN 'charge_point' THEN ARRAY['ev_charging','adhoc_payment']
           WHEN 'extra_location' THEN ARRAY['locations']
           WHEN 'remote_support' THEN ARRAY['remote_support']
           ELSE ARRAY[]::text[] END) u(code)
    WHERE s.tenant_id=p_tenant AND s.product_kind='unit'
  UNION ALL
  SELECT tm.module_code, 'grant'::text, NULL::text, NULL::date, true
    FROM tenant_modules tm WHERE tm.tenant_id=p_tenant AND coalesce(tm.individual_grant,false)
$function$;
REVOKE ALL ON FUNCTION public._tenant_module_sources(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._tenant_module_sources(uuid) TO service_role;

-- [section:effective]
CREATE OR REPLACE FUNCTION public.effective_tenant_modules(p_tenant uuid)
 RETURNS TABLE(module_code text, is_enabled boolean, valid_until date)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
IF NOT (coalesce(auth.role(),'')='service_role'
  OR coalesce(can_portal_read(auth.uid(),'commercial'),false)
  OR coalesce(can_manage_partner_billing((SELECT partner_id FROM tenants WHERE id=p_tenant)),false)
  OR EXISTS(SELECT 1 FROM profiles WHERE (user_id=auth.uid() OR id=auth.uid()) AND tenant_id=p_tenant)
  OR EXISTS(SELECT 1 FROM support_sessions WHERE super_admin_user_id=auth.uid() AND tenant_id=p_tenant AND ended_at IS NULL)) THEN
  RAISE EXCEPTION 'Keine Berechtigung';
END IF;
RETURN QUERY WITH src AS (SELECT s.module_code code, s.kind, s.ended_on, s.valid FROM public._tenant_module_sources(p_tenant) s),
codes AS (SELECT tm.module_code code FROM tenant_modules tm WHERE tm.tenant_id=p_tenant UNION SELECT s.code FROM src s)
SELECT c.code,
  EXISTS(SELECT 1 FROM src s WHERE s.code=c.code AND s.valid),
  CASE WHEN EXISTS(SELECT 1 FROM src s WHERE s.code=c.code AND s.valid AND s.ended_on IS NULL) THEN NULL
       ELSE (SELECT max(s.ended_on) FROM src s WHERE s.code=c.code) END
FROM codes c;
END $function$;
REVOKE ALL ON FUNCTION public.effective_tenant_modules(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.effective_tenant_modules(uuid) TO authenticated, service_role;

-- Anzeige „Rechte aus Paketen“: Quelle je Modul. Gleiche Berechtigung wie die Rechteberechnung.
CREATE OR REPLACE FUNCTION public.tenant_module_sources(p_tenant uuid)
 RETURNS TABLE(module_code text, kind text, ref text, ended_on date, valid boolean)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
PERFORM 1 FROM public.effective_tenant_modules(p_tenant) LIMIT 1;
RETURN QUERY SELECT s.module_code, s.kind, s.ref, s.ended_on, s.valid FROM public._tenant_module_sources(p_tenant) s;
END $function$;
REVOKE ALL ON FUNCTION public.tenant_module_sources(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.tenant_module_sources(uuid) TO authenticated, service_role;

-- Nur Server: Tenants, für die ein Modul nach der neuen Regel sichtbar ist (z. B. Auswahl für Lade-Rechnungen).
CREATE OR REPLACE FUNCTION public.tenants_with_module(p_module text)
 RETURNS TABLE(tenant_id uuid)
 LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
  SELECT t.id FROM tenants t
  WHERE EXISTS(SELECT 1 FROM public._tenant_module_sources(t.id) s WHERE s.module_code=p_module AND s.valid)
$function$;
REVOKE ALL ON FUNCTION public.tenants_with_module(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.tenants_with_module(text) TO service_role;

-- [section:bestandsschutz]
-- Einmalig: eingeschaltete, durch nichts gedeckte Module werden Einzelfreischaltung.
-- Ein Modul mit abgelaufener Paket- oder Einheitenbuchung gilt hier als gedeckt: beendete Verträge leben nicht wieder auf. Der Vermerk an der Spalte
-- verhindert, dass eine spätere Wiederholung zurückgenommene Freischaltungen erneut setzt.
DO $$
DECLARE n integer := 0; att smallint;
BEGIN
  SELECT attnum INTO att FROM pg_attribute WHERE attrelid='public.tenant_modules'::regclass AND attname='individual_grant';
  IF coalesce(col_description('public.tenant_modules'::regclass, att),'') LIKE '%bestandsschutz-0137%' THEN
    RAISE NOTICE '0137 Bestandsschutz: bereits ausgeführt, keine Änderung';
    RETURN;
  END IF;
  WITH upd AS (
    UPDATE public.tenant_modules tm SET individual_grant=true
    WHERE tm.is_enabled AND NOT coalesce(tm.individual_grant,false)
      AND NOT EXISTS(SELECT 1 FROM public._tenant_module_sources(tm.tenant_id) s
                     WHERE s.module_code=tm.module_code AND s.kind<>'grant')
    RETURNING tm.tenant_id, tm.module_code
  ), ins AS (
    INSERT INTO public.audit_logs(action, entity_type, entity_label, tenant_id, actor_email, before, after, metadata)
    SELECT 'tenant_module.grant_bestandsschutz','tenant_module',u.module_code,u.tenant_id,'migration-0137',
           jsonb_build_object('individual_grant',false), jsonb_build_object('individual_grant',true),
           jsonb_build_object('reason','Bestandsschutz: Modul war eingeschaltet und durch kein Paket, keine Einheit und nicht durch die Basis gedeckt')
    FROM upd u RETURNING 1
  ) SELECT count(*) INTO n FROM ins;
  COMMENT ON COLUMN public.tenant_modules.individual_grant IS 'Einzelfreischaltung (Sichtbarkeit ohne Paket). bestandsschutz-0137 ausgeführt.';
  RAISE NOTICE '0137 Bestandsschutz: % Einzelfreischaltungen gesetzt', n;
END $$;
COMMENT ON COLUMN public.tenant_modules.is_enabled IS 'Nur noch Altabrechnung (Modulpreise). Für die Sichtbarkeit gilt effective_tenant_modules.';

-- [section:grant]
-- Einzelfreischaltung: nur kaufmännische Portal-Admins, mit Begründung und Protokoll.
-- Altvertrag (ohne Paket-Abrechnung): der alte Schalter läuft mit, damit die Monatsrechnung folgt.
CREATE OR REPLACE FUNCTION public.set_tenant_module_grant(p_tenant uuid, p_module text, p_grant boolean, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE t tenants; o tenant_modules; n tenant_modules; legacy boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT coalesce(can_portal_write(auth.uid(),'commercial'),false) THEN RAISE EXCEPTION 'Keine Berechtigung'; END IF;
  IF p_grant IS NULL OR p_module IS NULL OR p_module !~ '^[a-z0-9_]{2,64}$' THEN RAISE EXCEPTION 'Ungültige Eingabe'; END IF;
  IF length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'Begründung erforderlich (mindestens 5 Zeichen)'; END IF;
  SELECT * INTO t FROM tenants WHERE id=p_tenant AND deleted_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant fehlt'; END IF;
  IF EXISTS(SELECT 1 FROM pricing_packages p JOIN pricing_package_modules pm ON pm.package_code=p.code WHERE p.always_active AND pm.module_code=p_module) THEN
    RAISE EXCEPTION 'Basismodul ist immer aktiv';
  END IF;
  legacy := NOT coalesce(t.package_billing,false);
  SELECT * INTO o FROM tenant_modules WHERE tenant_id=p_tenant AND module_code=p_module FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO tenant_modules(tenant_id,module_code,is_enabled,individual_grant,enabled_at,disabled_at)
    VALUES(p_tenant,p_module,legacy AND p_grant,p_grant,now(),CASE WHEN legacy AND p_grant THEN NULL ELSE now() END)
    RETURNING * INTO n;
  ELSE
    UPDATE tenant_modules SET individual_grant=p_grant,
      is_enabled=CASE WHEN legacy THEN p_grant ELSE is_enabled END,
      enabled_at=CASE WHEN legacy AND p_grant AND NOT is_enabled THEN now() ELSE enabled_at END,
      disabled_at=CASE WHEN legacy AND p_grant THEN NULL WHEN legacy AND is_enabled THEN now() ELSE disabled_at END
    WHERE id=o.id RETURNING * INTO n;
  END IF;
  INSERT INTO audit_logs(action,entity_type,entity_id,entity_label,tenant_id,partner_id,actor_user_id,actor_email,before,after,metadata)
  VALUES('tenant_module.individual_grant','tenant_module',n.id,p_module,p_tenant,t.partner_id,auth.uid(),
         nullif(auth.jwt()->>'email',''),
         jsonb_build_object('individual_grant',coalesce(o.individual_grant,false),'is_enabled',coalesce(o.is_enabled,false)),
         jsonb_build_object('individual_grant',n.individual_grant,'is_enabled',n.is_enabled),
         jsonb_build_object('reason',trim(p_reason),'legacy_contract',legacy,'billing_changed',legacy AND coalesce(o.is_enabled,false) IS DISTINCT FROM n.is_enabled));
  RETURN jsonb_build_object('individual_grant',n.individual_grant,'is_enabled',n.is_enabled,'legacy_contract',legacy);
END $function$;
REVOKE ALL ON FUNCTION public.set_tenant_module_grant(uuid,text,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_tenant_module_grant(uuid,text,boolean,text) TO authenticated, service_role;

-- [section:booking]
-- Buchen verlangt keinen eingeschalteten Modulschalter mehr; die Prüfung „Nicht im Partnerportfolio“ bleibt.

CREATE OR REPLACE FUNCTION public.create_license_sale(p_tenant uuid, p_kind text, p_code text, p_quantity integer, p_cadence text, p_price numeric, p_start date, p_payment text, p_request uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE t tenants; v_price numeric; v_label text; v_id uuid; v_mods text[]; m text; BEGIN
IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Nicht angemeldet'; END IF;
SELECT * INTO t FROM tenants WHERE id=p_tenant AND deleted_at IS NULL FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Kunde fehlt'; END IF;
v_id:=preflight_license_sale(p_tenant,p_kind,p_code,p_quantity,p_cadence,p_price,p_start,p_payment,p_request); IF v_id IS NOT NULL THEN RETURN v_id; END IF;
IF p_kind='package' THEN
SELECT CASE WHEN t.partner_id IS NULL THEN uvp ELSE ek END,name INTO v_price,v_label FROM pricing_packages WHERE code=p_code AND active AND NOT always_active;
SELECT array_agg(module_code) INTO v_mods FROM pricing_package_modules WHERE package_code=p_code;
ELSE
SELECT CASE WHEN t.partner_id IS NULL THEN coalesce(new_sale_uvp,uvp) ELSE ek END,CASE WHEN code='charge_point' THEN 'Ladeinfrastruktur je Ladepunkt' WHEN code='remote_support' THEN 'Remote-Support-Flatrate' WHEN code='setup' THEN 'Einrichtung (einmalig)' ELSE name END INTO v_price,v_label FROM pricing_unit_prices WHERE code=p_code;
v_mods:=ARRAY[]::text[];
END IF;
IF v_price IS NULL THEN RAISE EXCEPTION 'Katalogpreis fehlt'; END IF;
FOREACH m IN ARRAY coalesce(v_mods,ARRAY[]::text[]) LOOP
IF t.partner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM partner_modules WHERE partner_id=t.partner_id AND module_code=m) THEN RAISE EXCEPTION 'Nicht im Partnerportfolio'; END IF;
END LOOP;
INSERT INTO license_sales(tenant_id,partner_id,product_kind,product_code,label,quantity,cadence,payment_method,sale_price,purchase_price,starts_on,next_period,request_id,created_by) VALUES(p_tenant,t.partner_id,p_kind,p_code,v_label,p_quantity,p_cadence,p_payment,p_price,v_price,p_start,p_start,p_request,auth.uid()) RETURNING id INTO v_id;
PERFORM bill_license_sale(v_id,p_start,true); RETURN v_id; END $function$;

CREATE OR REPLACE FUNCTION public.finalize_license_sale_discount(p_tenant uuid, p_kind text, p_code text, p_quantity integer, p_cadence text, p_price numeric, p_start date, p_payment text, p_request uuid, p_discount numeric DEFAULT 0, p_discount_from date DEFAULT NULL::date, p_discount_to date DEFAULT NULL::date, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE t public.tenants; v_id uuid; v_price numeric; v_list numeric; v_label text; v_mods text[]; m text; individual boolean;
BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,0)); v_id:=public.preflight_license_sale(p_tenant,p_kind,p_code,p_quantity,p_cadence,p_price,p_start,p_payment,p_request); IF v_id IS NOT NULL THEN RETURN v_id; END IF;
SELECT * INTO t FROM public.tenants WHERE id=p_tenant AND deleted_at IS NULL FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Tenant fehlt'; END IF;
IF p_discount IS NULL OR p_discount<0 OR p_discount>100 THEN RAISE EXCEPTION 'Rabatt muss zwischen 0 und 100 Prozent liegen'; END IF;
IF p_kind='package' THEN SELECT CASE WHEN t.partner_id IS NULL THEN uvp ELSE ek END,uvp,name INTO v_price,v_list,v_label FROM public.pricing_packages WHERE code=p_code AND active AND NOT always_active; SELECT array_agg(module_code) INTO v_mods FROM public.pricing_package_modules WHERE package_code=p_code;
ELSE SELECT CASE WHEN t.partner_id IS NULL THEN coalesce(new_sale_uvp,uvp) ELSE ek END,coalesce(new_sale_uvp,uvp),CASE WHEN code='charge_point' THEN 'Ladeinfrastruktur je Ladepunkt' WHEN code='remote_support' THEN 'Remote-Support-Flatrate' WHEN code='setup' THEN 'Einrichtung (einmalig)' ELSE name END INTO v_price,v_list,v_label FROM public.pricing_unit_prices WHERE code=p_code; v_mods:=CASE WHEN p_code='charge_point' THEN ARRAY['ev_charging','adhoc_payment'] WHEN p_code='extra_location' THEN ARRAY['locations'] ELSE ARRAY[]::text[] END; END IF;
IF v_price IS NULL OR v_list IS NULL THEN RAISE EXCEPTION 'Katalogpreis fehlt'; END IF;
individual:=abs(round(v_list*(1-p_discount/100),2)-p_price)>0.004; IF individual AND length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'Abweichender Preis benötigt eine Begründung'; END IF;
FOREACH m IN ARRAY coalesce(v_mods,ARRAY[]::text[]) LOOP IF t.partner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.partner_modules WHERE partner_id=t.partner_id AND module_code=m) THEN RAISE EXCEPTION 'Nicht im Partnerportfolio'; END IF; END LOOP;
INSERT INTO public.license_sales(tenant_id,partner_id,product_kind,product_code,label,quantity,cadence,payment_method,sale_price,purchase_price,starts_on,next_period,request_id,created_by,customer_discount_pct,list_sale_price,discount_starts_on,discount_ends_on,price_individual,price_reason) VALUES(p_tenant,t.partner_id,p_kind,p_code,v_label,p_quantity,p_cadence,p_payment,p_price,v_price,p_start,p_start,p_request,auth.uid(),p_discount,v_list,p_discount_from,p_discount_to,individual,CASE WHEN individual THEN p_reason ELSE NULL END) RETURNING id INTO v_id;
PERFORM public.bill_license_sale(v_id,p_start,true); RETURN v_id;
END $function$;

CREATE OR REPLACE FUNCTION public.finalize_license_sale_options(p_tenant uuid, p_kind text, p_code text, p_quantity integer, p_cadence text, p_price numeric, p_start date, p_payment text, p_request uuid, p_discount numeric DEFAULT 0, p_discount_from date DEFAULT NULL::date, p_discount_to date DEFAULT NULL::date, p_reason text DEFAULT NULL::text, p_after text DEFAULT 'continue'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE t tenants; v_id uuid; v_price numeric; v_list numeric; v_label text; v_mods text[]; m text; individual boolean;
BEGIN
PERFORM pg_advisory_xact_lock(hashtextextended(p_request::text,0)); v_id:=preflight_license_sale(p_tenant,p_kind,p_code,p_quantity,p_cadence,p_price,p_start,p_payment,p_request); IF v_id IS NOT NULL THEN RETURN v_id; END IF;
SELECT * INTO t FROM tenants WHERE id=p_tenant AND deleted_at IS NULL FOR UPDATE;
IF p_discount IS NULL OR p_discount<0 OR p_discount>100 THEN RAISE EXCEPTION 'Rabatt muss zwischen 0 und 100 Prozent liegen'; END IF;
IF p_kind='package' THEN SELECT CASE WHEN t.partner_id IS NULL THEN uvp ELSE ek END,uvp,name INTO v_price,v_list,v_label FROM pricing_packages WHERE code=p_code AND active AND NOT always_active; SELECT array_agg(module_code) INTO v_mods FROM pricing_package_modules WHERE package_code=p_code;
ELSE SELECT CASE WHEN t.partner_id IS NULL THEN coalesce(new_sale_uvp,uvp) ELSE ek END,coalesce(new_sale_uvp,uvp),CASE WHEN code='charge_point' THEN 'Ladeinfrastruktur je Ladepunkt' WHEN code='remote_support' THEN 'Remote-Support-Flatrate' WHEN code='setup' THEN 'Einrichtung (einmalig)' ELSE name END INTO v_price,v_list,v_label FROM pricing_unit_prices WHERE code=p_code; v_mods:=CASE WHEN p_code='charge_point' THEN ARRAY['ev_charging','adhoc_payment'] WHEN p_code='extra_location' THEN ARRAY['locations'] ELSE ARRAY[]::text[] END; END IF;
IF v_price IS NULL OR v_list IS NULL THEN RAISE EXCEPTION 'Katalogpreis fehlt'; END IF;
individual:=abs(round(v_list*(1-p_discount/100),2)-p_price)>0.004; IF individual AND length(trim(coalesce(p_reason,'')))<5 THEN RAISE EXCEPTION 'Abweichender Preis benötigt eine Begründung'; END IF;
FOREACH m IN ARRAY coalesce(v_mods,ARRAY[]::text[]) LOOP IF t.partner_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM partner_modules WHERE partner_id=t.partner_id AND module_code=m) THEN RAISE EXCEPTION 'Nicht im Partnerportfolio'; END IF; END LOOP;
INSERT INTO license_sales(tenant_id,partner_id,product_kind,product_code,label,quantity,cadence,payment_method,sale_price,purchase_price,starts_on,next_period,request_id,created_by,customer_discount_pct,list_sale_price,discount_starts_on,discount_ends_on,discount_after,ended_on,price_individual,price_reason) VALUES(p_tenant,t.partner_id,p_kind,p_code,v_label,p_quantity,p_cadence,p_payment,p_price,v_price,p_start,p_start,p_request,auth.uid(),p_discount,v_list,p_discount_from,p_discount_to,p_after,CASE WHEN p_after='end' THEN p_discount_to ELSE NULL END,individual,CASE WHEN individual THEN p_reason ELSE NULL END) RETURNING id INTO v_id;
PERFORM bill_license_sale(v_id,p_start,true); RETURN v_id; END $function$;


-- [section:package_billing]
-- Umstellung auf Paket-Abrechnung: bestehende Einzelfreischaltungen (Bestandsschutz) bleiben erhalten,
-- neue kommen hinzu; zurückgenommen wird nur ausdrücklich über set_tenant_module_grant.
CREATE OR REPLACE FUNCTION public.set_tenant_package_billing(p_tenant uuid, p_enabled boolean, p_individual text[])
 RETURNS date
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE v_from date; BEGIN
IF NOT can_portal_write(auth.uid(),'commercial') THEN RAISE EXCEPTION 'Nur AICONO-Admins dürfen die Abrechnung umstellen'; END IF;
IF NOT EXISTS(SELECT 1 FROM tenants WHERE id=p_tenant AND deleted_at IS NULL) THEN RAISE EXCEPTION 'Kunde fehlt'; END IF;
IF p_enabled THEN
v_from:=(date_trunc('month',(now() AT TIME ZONE 'Europe/Berlin')) + interval '1 month')::date;
UPDATE tenants SET package_billing=true,package_billing_from=v_from,package_billing_set_by=auth.uid(),package_billing_set_at=now() WHERE id=p_tenant;
UPDATE tenant_modules SET individual_grant=true WHERE tenant_id=p_tenant AND NOT coalesce(individual_grant,false) AND module_code = ANY(coalesce(p_individual,ARRAY[]::text[]));
ELSE
UPDATE tenants SET package_billing=false,package_billing_from=NULL,package_billing_set_by=auth.uid(),package_billing_set_at=now() WHERE id=p_tenant;
END IF;
RETURN v_from; END $function$;
