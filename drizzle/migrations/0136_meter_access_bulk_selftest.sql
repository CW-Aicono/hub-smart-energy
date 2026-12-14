-- v1.71.0 Selbsttest für set_user_meter_access_bulk: nutzt Bestandsdaten, rollt alles zurück, nur für Server/Deploy aufrufbar.
CREATE OR REPLACE FUNCTION public.meter_access_bulk_selftest()
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $selftest$
DECLARE
  v_res jsonb := '[]'::jsonb;
  v_tenant uuid; v_u uuid; v_a uuid; v_b uuid; v_m1 uuid; v_m2 uuid; v_m3 uuid; v_mx uuid;
  v_today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
  n bigint; n2 bigint; ok boolean; v_err text; r jsonb; v_snap jsonb; v_snap2 jsonb; v_log record;
BEGIN
  BEGIN
    SELECT p.tenant_id INTO v_tenant FROM public.profiles p
      JOIN public.user_roles ur ON ur.user_id = p.user_id AND ur.role = 'admin'
      WHERE p.tenant_id IS NOT NULL
        AND (SELECT count(*) FROM public.meters m WHERE m.tenant_id = p.tenant_id) >= 3
      GROUP BY p.tenant_id HAVING count(*) >= 2 ORDER BY count(*) DESC LIMIT 1;
    IF v_tenant IS NULL THEN RETURN jsonb_build_array(jsonb_build_object('test','fixtures','ok',false,'detail','kein geeigneter Tenant')); END IF;
    SELECT p.user_id INTO v_u FROM public.profiles p WHERE p.tenant_id = v_tenant
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role <> 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.partner_members pm WHERE pm.user_id = p.user_id)
      ORDER BY (p.email LIKE 'support+%') DESC, p.user_id LIMIT 1;
    SELECT p.user_id INTO v_a FROM public.profiles p WHERE p.tenant_id = v_tenant AND p.user_id <> v_u
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role::text IN ('super_admin','portal_technical')) LIMIT 1;
    SELECT p.user_id INTO v_b FROM public.profiles p WHERE p.tenant_id IS NOT NULL AND p.tenant_id <> v_tenant
      AND EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = p.user_id AND ur.role::text IN ('super_admin','portal_technical'))
      AND NOT EXISTS (SELECT 1 FROM public.partner_members pm WHERE pm.user_id = p.user_id) LIMIT 1;
    SELECT (array_agg(m.id ORDER BY m.id))[1], (array_agg(m.id ORDER BY m.id))[2], (array_agg(m.id ORDER BY m.id))[3]
      INTO v_m1, v_m2, v_m3 FROM public.meters m WHERE m.tenant_id = v_tenant;
    SELECT m.id INTO v_mx FROM public.meters m WHERE m.tenant_id <> v_tenant LIMIT 1;
    IF v_u IS NULL OR v_a IS NULL OR v_b IS NULL OR v_m3 IS NULL OR v_mx IS NULL THEN
      RETURN jsonb_build_array(jsonb_build_object('test','fixtures','ok',false,'detail','Bestandsdaten reichen nicht'));
    END IF;

    DELETE FROM public.user_roles WHERE user_id = v_u;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_u, 'user');
    DELETE FROM public.user_meter_access WHERE user_id = v_u;
    UPDATE public.meters SET visibility_mode = 'restricted' WHERE id IN (v_m1, v_m2, v_m3);

    -- Tenant-Admin
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_a, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_a::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;

    r := public.set_user_meter_access_bulk(v_u, jsonb_build_array(
      jsonb_build_object('meter_id', v_m1, 'action', 'grant', 'valid_from', v_today - 5, 'valid_to', NULL),
      jsonb_build_object('meter_id', v_m2, 'action', 'grant', 'valid_from', v_today, 'valid_to', v_today + 30)));
    SELECT count(*) INTO n FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','01 Admin speichert zwei Freigaben in einem Schritt','ok', n = 2 AND (r->>'changed')::boolean AND (r->>'granted')::int = 2,'detail', r);

    -- Beide Dialoge lesen dieselbe Tabelle: je Benutzer und je Zähler derselbe Stand
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap
      FROM public.user_meter_access WHERE user_id = v_u;
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE meter_id IN (v_m1, v_m2, v_m3) AND user_id = v_u;
    v_res := v_res || jsonb_build_object('test','02 Benutzer-Dialog und Zähler-Dialog lesen denselben Stand','ok', v_snap = v_snap2 AND jsonb_array_length(v_snap) = 2);

    -- Ein ungültiger Zähler in der Liste → nichts wird gespeichert
    ok := false;
    BEGIN
      PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(
        jsonb_build_object('meter_id', v_m3, 'action', 'grant'),
        jsonb_build_object('meter_id', v_m1, 'action', 'revoke'),
        jsonb_build_object('meter_id', gen_random_uuid(), 'action', 'grant')));
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','03 Unbekannter Zähler in der Liste: abgelehnt, nichts gespeichert','ok', ok AND v_snap = v_snap2);

    -- Zähler eines fremden Tenants in der Liste
    ok := false;
    BEGIN
      PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(
        jsonb_build_object('meter_id', v_m3, 'action', 'grant'),
        jsonb_build_object('meter_id', v_mx, 'action', 'grant')));
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','04 Zähler eines fremden Tenants in der Liste: abgelehnt, nichts gespeichert','ok', ok AND v_snap = v_snap2);

    -- „Gültig ab“ nach „Gültig bis“
    ok := false;
    BEGIN
      PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(
        jsonb_build_object('meter_id', v_m3, 'action', 'grant'),
        jsonb_build_object('meter_id', v_m2, 'action', 'grant', 'valid_from', v_today, 'valid_to', v_today - 1)));
    EXCEPTION WHEN invalid_parameter_value THEN ok := true; END;
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','05 Ungültiger Zeitraum in der Liste: abgelehnt, nichts gespeichert','ok', ok AND v_snap = v_snap2);

    -- Ziel ist ein Admin
    ok := false;
    BEGIN PERFORM public.set_user_meter_access_bulk(v_a, jsonb_build_array(jsonb_build_object('meter_id', v_m3, 'action', 'grant')));
    EXCEPTION WHEN invalid_parameter_value THEN ok := true; END;
    SELECT count(*) INTO n FROM public.user_meter_access WHERE user_id = v_a;
    v_res := v_res || jsonb_build_object('test','06 Freigaben für einen Admin werden abgelehnt','ok', ok AND n = 0);

    -- Entfernen und Ändern in einem Schritt, danach ohne Änderung
    r := public.set_user_meter_access_bulk(v_u, jsonb_build_array(
      jsonb_build_object('meter_id', v_m1, 'action', 'revoke'),
      jsonb_build_object('meter_id', v_m2, 'action', 'grant', 'valid_from', v_today, 'valid_to', NULL),
      jsonb_build_object('meter_id', v_m3, 'action', 'grant', 'valid_from', NULL, 'valid_to', v_today - 1)));
    SELECT count(*) FILTER (WHERE meter_id = v_m1), count(*) FILTER (WHERE meter_id = v_m2 AND valid_to IS NULL) + count(*) FILTER (WHERE meter_id = v_m3 AND valid_to = v_today - 1)
      INTO n, n2 FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','07 Entfernen, Ändern und Hinzufügen in einem Schritt','ok', n = 0 AND n2 = 2 AND (r->>'revoked')::int = 1,'detail', r);
    r := public.set_user_meter_access_bulk(v_u, jsonb_build_array(
      jsonb_build_object('meter_id', v_m2, 'action', 'grant', 'valid_from', v_today, 'valid_to', NULL),
      jsonb_build_object('meter_id', v_m1, 'action', 'revoke')));
    v_res := v_res || jsonb_build_object('test','08 Aufruf ohne Änderung meldet „nichts geändert“','ok', NOT (r->>'changed')::boolean,'detail', r);

    -- Einzel-Funktion bleibt und protokolliert je Zeile
    PERFORM public.set_user_meter_access(v_m1, v_u, v_today, NULL);

    -- Der Benutzer selbst (kein Admin)
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap
      FROM public.user_meter_access WHERE user_id = v_u;
    ok := false;
    BEGIN PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(jsonb_build_object('meter_id', v_m3, 'action', 'grant', 'valid_to', NULL)));
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','09 Nicht-Admin wird abgelehnt, nichts gespeichert','ok', ok AND v_snap = v_snap2 AND jsonb_array_length(v_snap) = 3);

    -- Admin eines fremden Tenants
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_b::text, true);
    ok := false;
    BEGIN PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(jsonb_build_object('meter_id', v_m1, 'action', 'revoke')));
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','10 Admin eines fremden Tenants wird abgelehnt','ok', ok);
    -- … auch mit eigenen Zählern für den fremden Benutzer
    ok := false;
    BEGIN PERFORM public.set_user_meter_access_bulk(v_u, jsonb_build_array(jsonb_build_object('meter_id', v_mx, 'action', 'grant')));
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','11 Fremder Admin kann eigenen Zähler keinem fremden Benutzer freigeben','ok', ok);

    -- Ohne Anmeldung
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    PERFORM set_config('request.jwt.claim.sub', '', true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    SET LOCAL ROLE anon;
    ok := false;
    BEGIN PERFORM public.set_user_meter_access_bulk(v_u, '[]'::jsonb);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','12 Ohne Anmeldung nicht aufrufbar','ok', ok);

    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    SELECT jsonb_agg(jsonb_build_object('m', meter_id, 'f', valid_from, 't', valid_to) ORDER BY meter_id) INTO v_snap2
      FROM public.user_meter_access WHERE user_id = v_u;
    v_res := v_res || jsonb_build_object('test','13 Stand nach allen Ablehnungen unverändert','ok', v_snap = v_snap2);

    -- Audit: je Sammelschritt genau ein Eintrag mit vorher/nachher, keine Einzel-Einträge; Einzel-Funktion mit eigenem Eintrag
    SELECT count(*) INTO n FROM public.audit_logs WHERE action = 'meter_access.bulk_updated' AND entity_id = v_u AND created_at >= now();
    SELECT count(*) INTO n2 FROM public.audit_logs WHERE action IN ('meter_access.granted','meter_access.updated','meter_access.revoked') AND entity_id IN (v_m1, v_m2, v_m3) AND created_at >= now();
    SELECT * INTO v_log FROM public.audit_logs WHERE action = 'meter_access.bulk_updated' AND entity_id = v_u AND created_at >= now()
      AND jsonb_array_length(after->'grants') = 2 AND jsonb_array_length(before->'grants') = 2 LIMIT 1;
    v_res := v_res || jsonb_build_object('test','14 Zwei Sammelschritte = zwei Audit-Einträge mit vorher/nachher; Einzel-Funktion = ein eigener Eintrag','ok',
      n = 2 AND n2 = 1 AND v_log.id IS NOT NULL AND v_log.actor_user_id = v_a AND v_log.tenant_id = v_tenant,'detail', jsonb_build_object('bulk', n, 'einzel', n2));
    SELECT count(*) INTO n FROM public.meter_visibility_guard();
    v_res := v_res || jsonb_build_object('test','15 Vollständigkeitsprüfung der Zähler-Sichtbarkeit bleibt leer','ok', n = 0,'detail', n);
    RAISE EXCEPTION 'meter_access_bulk_selftest_rollback';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err <> 'meter_access_bulk_selftest_rollback' THEN
      v_res := v_res || jsonb_build_object('test','Abbruch','ok', false,'detail', v_err);
    END IF;
  END;
  RESET ROLE;
  RETURN v_res;
END
 $selftest$;
REVOKE ALL ON FUNCTION public.meter_access_bulk_selftest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meter_access_bulk_selftest() TO service_role;
