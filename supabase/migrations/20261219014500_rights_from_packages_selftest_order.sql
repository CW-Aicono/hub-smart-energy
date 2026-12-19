-- v1.72.0 Selbsttest (korrigierte Paketauswahl und Reihenfolge beim Beenden, ersetzt 0138/0139) für „Rechte nur noch aus Paketen“: legt zwei Test-Tenants an, rollt alles zurück, nur für Server/Deploy aufrufbar.
CREATE OR REPLACE FUNCTION public.rights_from_packages_selftest()
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $selftest$
DECLARE
  v_res jsonb := '[]'::jsonb;
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  v_today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
  v_admin uuid; v_pkgs text[]; v_base text[]; v_exp text[]; v_on text[]; v_beta text; v_err text;
  v_sale uuid; v_until date; n bigint; ok boolean; r jsonb; att smallint;
BEGIN
  BEGIN
    SELECT ur.user_id INTO v_admin FROM public.user_roles ur WHERE ur.role = 'super_admin' ORDER BY ur.user_id LIMIT 1;
    -- Zwei buchbare Pakete: das erste ohne Voraussetzung, das zweite darf das erste voraussetzen.
    -- Das Paket der Ladeinfrastruktur wird nicht gebucht (Ladepunkte laufen über die Einheit).
    SELECT ARRAY[p.code] INTO v_pkgs FROM public.pricing_packages p
      WHERE p.active AND NOT p.always_active AND p.requires_package IS NULL AND NOT p.requires_any_other
        AND NOT EXISTS (SELECT 1 FROM public.pricing_package_modules pm WHERE pm.package_code = p.code AND pm.module_code = 'ev_charging')
      ORDER BY p.sort, p.code LIMIT 1;
    SELECT v_pkgs || p.code INTO v_pkgs FROM public.pricing_packages p
      WHERE p.active AND NOT p.always_active AND p.code <> v_pkgs[1] AND (p.requires_package IS NULL OR p.requires_package = v_pkgs[1])
        AND NOT EXISTS (SELECT 1 FROM public.pricing_package_modules pm WHERE pm.package_code = p.code AND pm.module_code = 'ev_charging')
      ORDER BY p.sort, p.code LIMIT 1;
    SELECT array_agg(DISTINCT pm.module_code) INTO v_base FROM public.pricing_packages p
      JOIN public.pricing_package_modules pm ON pm.package_code = p.code WHERE p.always_active;
    SELECT f.module_code INTO v_beta FROM public.module_catalog_flags f WHERE f.visibility = 'on_request'
      AND NOT EXISTS (SELECT 1 FROM public.pricing_package_modules pm WHERE pm.module_code = f.module_code) ORDER BY 1 LIMIT 1;
    IF v_admin IS NULL OR coalesce(array_length(v_pkgs, 1), 0) < 2 OR v_base IS NULL OR v_beta IS NULL THEN
      RETURN jsonb_build_array(jsonb_build_object('test','fixtures','ok',false,'detail','Katalog oder Portal-Admin fehlt'));
    END IF;

    -- Portal-Admin (kaufmännisch)
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_admin::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

    INSERT INTO public.tenants(id, name, slug) VALUES
      (a, 'Selbsttest Rechte A', 'selftest-rights-' || replace(a::text, '-', '')),
      (b, 'Selbsttest Rechte B', 'selftest-rights-' || replace(b::text, '-', ''));
    DELETE FROM public.tenant_modules WHERE tenant_id IN (a, b);

    -- Testkunde A: zwei Pakete und ein Ladepunkt, alle Schalter aus
    INSERT INTO public.license_sales(tenant_id, product_kind, product_code, label, quantity, cadence, payment_method, sale_price, purchase_price, starts_on, request_id)
    VALUES (a, 'package', v_pkgs[1], 'Selbsttest', 1, 'monthly', 'invoice', 0, 0, v_today, gen_random_uuid());
    INSERT INTO public.license_sales(tenant_id, product_kind, product_code, label, quantity, cadence, payment_method, sale_price, purchase_price, starts_on, request_id)
    VALUES (a, 'package', v_pkgs[2], 'Selbsttest', 1, 'monthly', 'invoice', 0, 0, v_today, gen_random_uuid());
    INSERT INTO public.license_sales(tenant_id, product_kind, product_code, label, quantity, cadence, payment_method, sale_price, purchase_price, starts_on, request_id)
    VALUES (a, 'unit', 'charge_point', 'Selbsttest', 1, 'monthly', 'invoice', 0, 0, v_today, gen_random_uuid());
    SELECT array_agg(DISTINCT c ORDER BY c) INTO v_exp FROM (
      SELECT unnest(v_base) c UNION SELECT pm.module_code FROM public.pricing_package_modules pm WHERE pm.package_code = ANY(v_pkgs)
      UNION SELECT unnest(ARRAY['ev_charging','adhoc_payment'])) x;
    INSERT INTO public.tenant_modules(tenant_id, module_code, is_enabled) SELECT a, c, false FROM unnest(v_exp) c
      ON CONFLICT (tenant_id, module_code) DO UPDATE SET is_enabled = false;
    SELECT array_agg(e.module_code ORDER BY e.module_code) INTO v_on FROM public.effective_tenant_modules(a) e WHERE e.is_enabled;
    v_res := v_res || jsonb_build_object('test','01 Pakete und Ladepunkt, alle Schalter aus: alle Paketmodule und Ladeinfrastruktur sichtbar','ok', v_on = v_exp,
      'detail', jsonb_build_object('sichtbar', coalesce(array_length(v_on,1),0), 'erwartet', array_length(v_exp,1)));

    DELETE FROM public.tenant_modules WHERE tenant_id = a;
    SELECT array_agg(e.module_code ORDER BY e.module_code) INTO v_on FROM public.effective_tenant_modules(a) e WHERE e.is_enabled;
    v_res := v_res || jsonb_build_object('test','02 Ohne gespeicherte Schalter-Zeilen fehlt kein gebuchtes Modul','ok', v_on = v_exp, 'detail', coalesce(array_length(v_on,1),0));

    -- Testkunde B: kein Paket, Beta-Modul eingeschaltet, keine Einzelfreischaltung
    INSERT INTO public.tenant_modules(tenant_id, module_code, is_enabled) VALUES (b, v_beta, true);
    SELECT array_agg(e.module_code ORDER BY e.module_code) INTO v_on FROM public.effective_tenant_modules(b) e WHERE e.is_enabled;
    v_res := v_res || jsonb_build_object('test','03 Kein Paket, Beta-Modul nur eingeschaltet: nur Basis sichtbar','ok',
      v_on = (SELECT array_agg(c ORDER BY c) FROM unnest(v_base) c), 'detail', to_jsonb(v_on));

    r := public.set_tenant_module_grant(b, v_beta, true, 'Selbsttest Pilotkunde');
    SELECT count(*) INTO n FROM public.audit_logs WHERE tenant_id = b AND action = 'tenant_module.individual_grant' AND entity_label = v_beta
      AND actor_user_id = v_admin AND metadata->>'reason' = 'Selbsttest Pilotkunde';
    ok := EXISTS (SELECT 1 FROM public.effective_tenant_modules(b) e WHERE e.module_code = v_beta AND e.is_enabled)
      AND EXISTS (SELECT 1 FROM public.tenant_module_sources(b) s WHERE s.module_code = v_beta AND s.kind = 'grant');
    v_res := v_res || jsonb_build_object('test','04 Einzelfreischaltung macht das Beta-Modul sichtbar, ein Protokolleintrag','ok', ok AND n = 1, 'detail', r);

    BEGIN
      PERFORM public.set_tenant_module_grant(b, v_beta, false, ' ');
      ok := false;
    EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT; ok := v_err LIKE 'Begründung%';
    END;
    v_res := v_res || jsonb_build_object('test','05 Einzelfreischaltung ohne Begründung wird abgelehnt','ok', ok, 'detail', v_err);

    -- Vertragsende
    -- Beendet wird das zweite Paket: das erste kann Voraussetzung des zweiten sein und ließe sich dann nicht zuerst beenden.
    SELECT id INTO v_sale FROM public.license_sales WHERE tenant_id = a AND product_kind = 'package' AND product_code = v_pkgs[2];
    UPDATE public.license_sales SET ended_on = v_today - 1 WHERE id = v_sale;
    SELECT count(*) INTO n FROM public.effective_tenant_modules(a) e
      JOIN public.pricing_package_modules pm ON pm.module_code = e.module_code AND pm.package_code = v_pkgs[2]
      WHERE e.is_enabled AND NOT (e.module_code = ANY(v_base))
        AND NOT EXISTS (SELECT 1 FROM public.pricing_package_modules o WHERE o.package_code = v_pkgs[1] AND o.module_code = e.module_code);
    v_res := v_res || jsonb_build_object('test','06 Paket mit Ende gestern: Module nicht mehr sichtbar','ok', n = 0, 'detail', n);

    UPDATE public.license_sales SET ended_on = v_today + 10 WHERE id = v_sale;
    SELECT count(*), max(e.valid_until) INTO n, v_until FROM public.effective_tenant_modules(a) e
      JOIN public.pricing_package_modules pm ON pm.module_code = e.module_code AND pm.package_code = v_pkgs[2]
      WHERE e.is_enabled AND NOT (e.module_code = ANY(v_base))
        AND NOT EXISTS (SELECT 1 FROM public.pricing_package_modules o WHERE o.package_code = v_pkgs[1] AND o.module_code = e.module_code);
    v_res := v_res || jsonb_build_object('test','07 Paket mit Ende in 10 Tagen: sichtbar mit „gültig bis“','ok', n > 0 AND v_until = v_today + 10, 'detail', jsonb_build_object('module', n, 'bis', v_until));

    SELECT count(*) INTO n FROM public.tenants_with_module('ev_charging') t WHERE t.tenant_id IN (a, b);
    ok := EXISTS (SELECT 1 FROM public.tenants_with_module('ev_charging') t WHERE t.tenant_id = a);
    v_res := v_res || jsonb_build_object('test','08 Server-Auswahl „Ladeinfrastruktur“ enthält A (Ladepunkt gebucht), nicht B','ok', ok AND n = 1, 'detail', n);

    -- Fremder Benutzer
    PERFORM set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
    BEGIN
      PERFORM 1 FROM public.effective_tenant_modules(a);
      ok := false;
    EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT; ok := v_err = 'Keine Berechtigung';
    END;
    v_res := v_res || jsonb_build_object('test','09 Fremder Benutzer: Rechteberechnung abgelehnt','ok', ok, 'detail', v_err);
    BEGIN
      PERFORM public.set_tenant_module_grant(b, v_beta, false, 'Fremder Versuch');
      ok := false;
    EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT; ok := v_err = 'Keine Berechtigung';
    END;
    v_res := v_res || jsonb_build_object('test','10 Fremder Benutzer: Einzelfreischaltung abgelehnt','ok', ok, 'detail', v_err);

    -- Rechte an den Funktionen und Buchungsprüfung
    SELECT count(*) INTO n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('_tenant_module_sources','effective_tenant_modules','tenant_module_sources','tenants_with_module','set_tenant_module_grant','rights_from_packages_selftest')
      AND (has_function_privilege('anon', p.oid, 'EXECUTE')
        OR (p.proname IN ('_tenant_module_sources','tenants_with_module','rights_from_packages_selftest') AND has_function_privilege('authenticated', p.oid, 'EXECUTE')));
    v_res := v_res || jsonb_build_object('test','11 Keine der Funktionen ist für Unangemeldete offen, Server-Funktionen nicht für Angemeldete','ok', n = 0, 'detail', n);

    SELECT count(*) INTO n FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('create_license_sale','finalize_license_sale_options','finalize_license_sale_discount')
      AND (p.prosrc LIKE '%Freigabeweg%' OR p.prosrc NOT LIKE '%Nicht im Partnerportfolio%');
    v_res := v_res || jsonb_build_object('test','12 Buchen verlangt keinen Modulschalter mehr, Portfolio-Prüfung bleibt','ok', n = 0, 'detail', n);

    SELECT attnum INTO att FROM pg_attribute WHERE attrelid = 'public.tenant_modules'::regclass AND attname = 'individual_grant';
    v_res := v_res || jsonb_build_object('test','13 Bestandsschutz ist als ausgeführt vermerkt (Wiederholung ändert nichts)','ok',
      coalesce(col_description('public.tenant_modules'::regclass, att), '') LIKE '%bestandsschutz-0137%', 'detail', null);

    RAISE EXCEPTION 'rights_from_packages_selftest_rollback';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err <> 'rights_from_packages_selftest_rollback' THEN
      v_res := v_res || jsonb_build_object('test','Abbruch','ok', false,'detail', v_err);
    END IF;
  END;
  RETURN v_res;
END
$selftest$;
REVOKE ALL ON FUNCTION public.rights_from_packages_selftest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rights_from_packages_selftest() TO service_role;
