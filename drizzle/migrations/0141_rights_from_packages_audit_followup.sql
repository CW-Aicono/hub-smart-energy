-- v1.72.0 Nachtrag: Einzelfreischaltungen bei der Umstellung auf Paket-Abrechnung werden protokolliert und
-- entstehen nur für Module ohne Paket- oder Einheitenbuchung (befristete Buchungen werden nicht zu dauerhaften Freischaltungen).
-- Bestehende Einzelfreischaltungen bleiben erhalten. Wiederholbar.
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
WITH upd AS (
  UPDATE tenant_modules tm SET individual_grant=true
  WHERE tm.tenant_id=p_tenant AND NOT coalesce(tm.individual_grant,false) AND tm.module_code = ANY(coalesce(p_individual,ARRAY[]::text[]))
    AND NOT EXISTS(SELECT 1 FROM public._tenant_module_sources(p_tenant) s WHERE s.module_code=tm.module_code AND s.kind<>'grant')
  RETURNING tm.id, tm.module_code, tm.is_enabled)
INSERT INTO audit_logs(action,entity_type,entity_id,entity_label,tenant_id,actor_user_id,actor_email,before,after,metadata)
SELECT 'tenant_module.individual_grant','tenant_module',u.id,u.module_code,p_tenant,auth.uid(),nullif(auth.jwt()->>'email',''),
       jsonb_build_object('individual_grant',false,'is_enabled',u.is_enabled),jsonb_build_object('individual_grant',true,'is_enabled',u.is_enabled),
       jsonb_build_object('reason','Umstellung auf Paket-Abrechnung: Modul ohne Paketzuordnung bleibt sichtbar','legacy_contract',false,'billing_changed',false)
FROM upd u;
ELSE
UPDATE tenants SET package_billing=false,package_billing_from=NULL,package_billing_set_by=auth.uid(),package_billing_set_at=now() WHERE id=p_tenant;
END IF;
RETURN v_from; END $function$;

-- Portal (kaufmännisch): Tenants, für die ein Modul nach der Rechteberechnung sichtbar ist. Nur für Übersichten im Portal.
CREATE OR REPLACE FUNCTION public.portal_tenants_with_module(p_module text)
 RETURNS TABLE(tenant_id uuid)
 LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$ BEGIN
IF NOT (coalesce(auth.role(),'')='service_role' OR coalesce(can_portal_read(auth.uid(),'commercial'),false)) THEN
  RAISE EXCEPTION 'Keine Berechtigung';
END IF;
RETURN QUERY SELECT t.tenant_id FROM public.tenants_with_module(p_module) t;
END $function$;
REVOKE ALL ON FUNCTION public.portal_tenants_with_module(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.portal_tenants_with_module(text) TO authenticated, service_role;
