-- v1.70.0 Selbsttest der Zähler-Sichtbarkeit: nutzt Bestandsdaten, rollt alles zurück, nur für Server/Deploy aufrufbar.
CREATE OR REPLACE FUNCTION public.meter_visibility_selftest()
RETURNS jsonb LANGUAGE plpgsql SET search_path TO 'public' AS $selftest$
DECLARE
  v_res jsonb := '[]'::jsonb;
  v_tenant uuid; v_u uuid; v_a2 uuid; v_b uuid; v_sa uuid; v_m1 uuid; v_m2 uuid; v_vm uuid; v_vs uuid;
  v_d date := (now() AT TIME ZONE 'Europe/Berlin')::date - 10;
  v_today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
  v_month date := date_trunc('month', ((now() AT TIME ZONE 'Europe/Berlin')::date - 10))::date;
  n bigint; n2 bigint; x double precision; y double precision; dmin date; tmin timestamptz; ok boolean; v_err text;
BEGIN
  BEGIN
    -- Fixtures aus dem Bestand (alles wird am Ende zurückgerollt)
    SELECT m.tenant_id, m.id INTO v_tenant, v_m1
    FROM public.meters m
    WHERE NOT m.is_archived AND NOT public.meter_is_virtual(m.id)
      AND NOT EXISTS (SELECT 1 FROM public.virtual_meter_sources v WHERE v.source_meter_id = m.id)
      AND (SELECT count(*) FROM public.user_roles r JOIN public.profiles p ON p.user_id = r.user_id
           WHERE p.tenant_id = m.tenant_id AND r.role = 'admin') >= 2
      AND EXISTS (SELECT 1 FROM public.meter_daily_totals_mv d WHERE d.meter_id = m.id AND d.bucket_start >= v_d)
    ORDER BY (SELECT count(*) FROM public.meter_daily_totals_mv d WHERE d.meter_id = m.id AND d.bucket_start >= v_month) DESC
    LIMIT 1;
    IF v_m1 IS NULL THEN RETURN jsonb_build_array(jsonb_build_object('test','fixtures','ok',false,'detail','kein geeigneter Tenant/Zähler')); END IF;
    SELECT m.id INTO v_m2 FROM public.meters m WHERE m.tenant_id = v_tenant AND m.id <> v_m1 AND NOT m.is_archived AND NOT public.meter_is_virtual(m.id)
      AND NOT EXISTS (SELECT 1 FROM public.virtual_meter_sources v WHERE v.source_meter_id = m.id) LIMIT 1;
    SELECT p.user_id INTO v_u FROM public.profiles p WHERE p.tenant_id = v_tenant
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role <> 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.partner_members pm WHERE pm.user_id = p.user_id)
      ORDER BY (p.email LIKE 'support+%') DESC, p.user_id LIMIT 1;
    SELECT p.user_id INTO v_a2 FROM public.profiles p WHERE p.tenant_id = v_tenant AND p.user_id <> v_u
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role::text IN ('super_admin','portal_technical')) LIMIT 1;
    SELECT p.user_id INTO v_b FROM public.profiles p WHERE p.tenant_id IS NOT NULL AND p.tenant_id <> v_tenant
      AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role = 'admin')
      AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p.user_id AND r.role::text IN ('super_admin','portal_technical'))
      AND NOT EXISTS (SELECT 1 FROM public.partner_members pm WHERE pm.user_id = p.user_id) LIMIT 1;
    SELECT r.user_id INTO v_sa FROM public.user_roles r WHERE r.role = 'super_admin' LIMIT 1;
    SELECT v.virtual_meter_id, v.source_meter_id INTO v_vm, v_vs FROM public.virtual_meter_sources v
      JOIN public.meters m ON m.id = v.virtual_meter_id WHERE m.tenant_id = v_tenant AND v.source_meter_id IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM public.virtual_meter_sources o WHERE o.virtual_meter_id = v.virtual_meter_id
                        AND (o.source_meter_id = v_m1 OR o.source_meter_id IS NULL)) LIMIT 1;

    DELETE FROM public.user_roles WHERE user_id = v_u;
    INSERT INTO public.user_roles (user_id, role) VALUES (v_u, 'user');
    DELETE FROM public.user_meter_access WHERE user_id = v_u;
    UPDATE public.meters SET visibility_mode = 'restricted' WHERE id = v_m1;
    UPDATE public.meters SET visibility_mode = 'all' WHERE id = v_m2;

    -- 1 Nutzer ohne Freigabe sieht den gesperrten Zähler nirgends
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;
    SELECT (SELECT count(*) FROM public.meters WHERE id = v_m1)
         + (SELECT count(*) FROM public.meter_power_readings_5min WHERE meter_id = v_m1 AND bucket >= now() - interval '30 days')
         + (SELECT count(*) FROM public.meter_power_readings_hourly WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_daily_totals_mv WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_weekly_totals WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_monthly_totals WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_period_totals WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_cumulative_readings WHERE meter_id = v_m1 AND reading_at >= now() - interval '2 days')
         + (SELECT count(*) FROM public.meter_readings WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.alert_rules WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.meter_data_quality_v WHERE meter_id = v_m1 AND day >= v_d) INTO n;
    v_res := v_res || jsonb_build_object('test','01 Nutzer ohne Freigabe: Tabellen, Summen, Alarme, Live-Werte','ok', n = 0,'detail', n);
    SELECT (SELECT count(*) FROM public.get_meter_daily_totals(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_period_sums(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_period_sums_with_fallback(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_daily_totals_with_fallback(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_daily_totals_split_with_fallback(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_totals_auto(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_daily_status(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.diagnose_meter_daily_values(ARRAY[v_m1], v_d, v_today))
         + (SELECT count(*) FROM public.get_power_readings_5min(ARRAY[v_m1], now() - interval '2 days', now()))
         + (SELECT count(*) FROM public.get_power_series_auto(ARRAY[v_m1], now() - interval '30 days', now(), 2000))
         + (SELECT count(*) FROM public.get_power_series_step(ARRAY[v_m1], now() - interval '2 days', now(), 15))
         + (SELECT count(*) FROM public.latest_meter_cumulative(ARRAY[v_m1]))
         + (SELECT count(*) FROM public.get_meter_daily_totals_split(ARRAY[v_m1], v_month, v_today))
         + (SELECT count(*) FROM public.get_meter_power_gauge_seed(ARRAY[v_m1], now() - interval '1 day', now() - interval '1 day', now()) g WHERE g.latest_value IS NOT NULL OR g.peak_abs > 0)
         + (CASE WHEN public.can_read_meter(v_m1) THEN 1 ELSE 0 END) INTO n;
    v_res := v_res || jsonb_build_object('test','02 Nutzer ohne Freigabe: alle Abfrage-Funktionen','ok', n = 0,'detail', n);
    SELECT count(*) INTO n FROM public.meters WHERE id = v_m2;
    v_res := v_res || jsonb_build_object('test','03 Nutzer sieht Zähler auf „Alle“ weiter','ok', n = 1,'detail', n);
    -- 7 Nutzer kann Sichtbarkeit und Freigaben nicht selbst ändern
    ok := false;
    BEGIN UPDATE public.meters SET visibility_mode = 'all' WHERE id = v_m1; GET DIAGNOSTICS n = ROW_COUNT; ok := (n = 0);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','04 Nutzer kann die Sichtbarkeit nicht direkt ändern','ok', ok);
    ok := false;
    BEGIN UPDATE public.meters SET visibility_mode = 'restricted' WHERE id = v_m2;
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','05 Nutzer kann einen sichtbaren Zähler nicht sperren','ok', ok);
    ok := false;
    BEGIN INSERT INTO public.user_meter_access (tenant_id, meter_id, user_id) VALUES (v_tenant, v_m1, v_u);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','06 Nutzer kann sich keine Freigabe direkt eintragen','ok', ok);
    ok := false;
    BEGIN PERFORM public.set_user_meter_access(v_m1, v_u, NULL, NULL);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','07 Nutzer kann die Freigabe-Funktion nicht nutzen','ok', ok);
    ok := false;
    BEGIN PERFORM public.refresh_meter_daily_totals(v_today, v_today, NULL, NULL);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','08 Wartungsfunktion für Nutzer gesperrt','ok', ok);
    ok := false;
    BEGIN PERFORM public.get_meter_daily_totals__unscoped(ARRAY[v_m1], v_month, v_today);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','09 Interne Funktion ohne Prüfung für Nutzer gesperrt','ok', ok);

    -- Admin desselben Tenants sieht alles
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_a2, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_a2::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;
    SELECT count(*) INTO n FROM public.meters WHERE id = v_m1;
    SELECT count(*) INTO n2 FROM public.get_meter_daily_totals_with_fallback(ARRAY[v_m1], v_month, v_today);
    v_res := v_res || jsonb_build_object('test','10 Tenant-Admin sieht den gesperrten Zähler und seine Werte','ok', n = 1 AND n2 > 0,'detail', n2);
    SELECT coalesce(sum(total_value), 0) INTO y FROM public.get_meter_daily_totals_with_fallback(ARRAY[v_m1], v_d, v_today - 1);
    -- Freigaben über die Funktion: unbefristet
    PERFORM public.set_user_meter_access(v_m1, v_u, NULL, NULL);
    ok := false;
    BEGIN PERFORM public.set_user_meter_access(v_m1, v_b, NULL, NULL);
    EXCEPTION WHEN check_violation THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','11 Freigabe an Benutzer eines anderen Tenants wird abgelehnt','ok', ok);

    -- Admin eines anderen Tenants
    IF v_b IS NOT NULL THEN
      RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_b, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', v_b::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      SET LOCAL ROLE authenticated;
      SELECT (SELECT count(*) FROM public.meters WHERE id IN (v_m1, v_m2))
           + (SELECT count(*) FROM public.get_meter_daily_totals(ARRAY[v_m1, v_m2], v_month, v_today))
           + (SELECT count(*) FROM public.get_meter_period_sums(ARRAY[v_m1, v_m2], v_month, v_today))
           + (SELECT count(*) FROM public.get_power_readings_5min(ARRAY[v_m1, v_m2], now() - interval '2 days', now()))
           + (SELECT count(*) FROM public.get_power_series_auto(ARRAY[v_m1, v_m2], now() - interval '2 days', now(), 2000))
           + (SELECT count(*) FROM public.latest_meter_cumulative(ARRAY[v_m1, v_m2]))
           + (CASE WHEN public.can_read_meter(v_m1) OR public.can_read_meter(v_m2) THEN 1 ELSE 0 END) INTO n;
      v_res := v_res || jsonb_build_object('test','12 Admin von Tenant B mit Zähler-ID aus Tenant A: nichts','ok', n = 0,'detail', n);
      ok := false;
      BEGIN PERFORM public.set_meter_visibility(v_m1, 'all');
      EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
      v_res := v_res || jsonb_build_object('test','13 Admin von Tenant B kann Zähler von Tenant A nicht freigeben','ok', ok);
    ELSE
      v_res := v_res || jsonb_build_object('test','12/13 Admin eines anderen Tenants','ok', NULL,'detail','übersprungen: kein zweiter Tenant');
    END IF;

    -- Nutzer mit unbefristeter Freigabe
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;
    SELECT count(*) INTO n FROM public.meter_daily_totals_mv WHERE meter_id = v_m1;
    SELECT count(*) INTO n2 FROM public.get_power_series_auto(ARRAY[v_m1], now() - interval '30 days', now(), 2000);
    v_res := v_res || jsonb_build_object('test','14 Unbefristete Freigabe (gültig bis leer) wirkt','ok', n > 0 AND n2 > 0 AND public.can_read_meter(v_m1),'detail', n);
    SELECT count(*) INTO n FROM public.user_meter_access;
    v_res := v_res || jsonb_build_object('test','15 Nutzer liest nur eigene Freigaben','ok', n = 1,'detail', n);

    -- Freigabe ab Datum (Einzug vor 10 Tagen)
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    UPDATE public.user_meter_access SET valid_from = v_d, valid_to = NULL WHERE meter_id = v_m1 AND user_id = v_u;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;
    SELECT min(bucket_start) INTO dmin FROM public.meter_daily_totals_mv WHERE meter_id = v_m1;
    SELECT min(bucket) INTO tmin FROM public.meter_power_readings_5min WHERE meter_id = v_m1 AND bucket >= v_month::timestamptz - interval '5 days';
    v_res := v_res || jsonb_build_object('test','16 Einzug: keine Werte des Vormieters (Tabellen)','ok',
      dmin >= v_d AND tmin >= (v_d::timestamp AT TIME ZONE 'Europe/Berlin'),'detail', dmin);
    SELECT min(day) INTO dmin FROM public.get_meter_daily_totals_with_fallback(ARRAY[v_m1], v_month - 40, v_today);
    SELECT min(bucket) INTO tmin FROM public.get_power_series_auto(ARRAY[v_m1], now() - interval '40 days', now(), 4000);
    v_res := v_res || jsonb_build_object('test','17 Einzug: keine Werte des Vormieters (Funktionen)','ok',
      dmin >= v_d AND tmin >= (v_d::timestamp AT TIME ZONE 'Europe/Berlin'),'detail', dmin);
    SELECT coalesce(sum(total_value), 0) INTO x FROM public.get_meter_period_sums_with_fallback(ARRAY[v_m1], v_month - 40, v_today - 1);
    v_res := v_res || jsonb_build_object('test','18 Monatssumme nur ab Einzug','ok', abs(x - y) < 0.001 AND y > 0,'detail', round(x::numeric, 3) || ' = ' || round(y::numeric, 3));
    SELECT count(*) INTO n FROM public.meter_monthly_totals WHERE meter_id = v_m1 AND bucket_start <= v_d;
    SELECT count(*) INTO n2 FROM public.meter_period_totals WHERE meter_id = v_m1 AND period_type IN ('month','year') AND period_start <= v_d;
    v_res := v_res || jsonb_build_object('test','19 Teil-Monate und Teil-Jahre werden nicht ausgeliefert','ok', n = 0 AND n2 = 0,'detail', n + n2);
    SELECT count(*), min(bucket_start) INTO n, dmin FROM public.get_meter_totals_auto(ARRAY[v_m1], v_today - 300, v_today);
    v_res := v_res || jsonb_build_object('test','20 Monatsraster aus Tageswerten im Zeitraum','ok', n >= 1 AND dmin >= date_trunc('month', v_d)::date,'detail', n);

    -- abgelaufene Freigabe
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    UPDATE public.user_meter_access SET valid_from = v_d - 20, valid_to = v_today - 1 WHERE meter_id = v_m1 AND user_id = v_u;
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
    PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
    PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
    SET LOCAL ROLE authenticated;
    SELECT (SELECT count(*) FROM public.meters WHERE id = v_m1) + (SELECT count(*) FROM public.meter_daily_totals_mv WHERE meter_id = v_m1)
         + (SELECT count(*) FROM public.get_meter_daily_totals(ARRAY[v_m1], v_month, v_today)) INTO n;
    v_res := v_res || jsonb_build_object('test','21 Abgelaufene Freigabe: nichts mehr sichtbar','ok', n = 0,'detail', n);

    -- virtueller Zähler
    IF v_vm IS NOT NULL THEN
      SELECT count(*) INTO n FROM public.meters WHERE id = v_vm;
      RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
      UPDATE public.meters SET visibility_mode = 'restricted' WHERE id = v_vs;
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_u, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', v_u::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      SET LOCAL ROLE authenticated;
      SELECT count(*) INTO n2 FROM public.meters WHERE id = v_vm;
      v_res := v_res || jsonb_build_object('test','22 Virtueller Zähler nur so offen wie seine Quellen','ok', n = 1 AND n2 = 0 AND NOT public.can_read_meter(v_vm),'detail', n || ' → ' || n2);
    ELSE
      v_res := v_res || jsonb_build_object('test','22 Virtueller Zähler','ok', NULL,'detail','übersprungen: kein virtueller Zähler');
    END IF;

    -- Portal-Admin und ohne Anmeldung
    IF v_sa IS NOT NULL THEN
      RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
      PERFORM set_config('request.jwt.claims', json_build_object('sub', v_sa, 'role', 'authenticated')::text, true);
      PERFORM set_config('request.jwt.claim.sub', v_sa::text, true);
      PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
      SET LOCAL ROLE authenticated;
      SELECT count(*) INTO n FROM public.meters WHERE id = v_m1;
      v_res := v_res || jsonb_build_object('test','23 Portal-Admin behält den Zugriff','ok', n = 1,'detail', n);
    END IF;
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    PERFORM set_config('request.jwt.claim.role', 'anon', true);
    SET LOCAL ROLE anon;
    BEGIN
      SELECT (SELECT count(*) FROM public.meters) + (SELECT count(*) FROM public.meter_daily_totals_mv)
           + (CASE WHEN public.can_read_meter(v_m1) THEN 1 ELSE 0 END) INTO n;
    EXCEPTION WHEN insufficient_privilege THEN n := 0; END;
    ok := false;
    BEGIN PERFORM public.get_power_series_auto(ARRAY[v_m1], now() - interval '1 day', now(), 100);
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    v_res := v_res || jsonb_build_object('test','24 Ohne Anmeldung: nichts, Funktionen gesperrt','ok', n = 0 AND ok,'detail', n);
    RESET ROLE; PERFORM set_config('request.jwt.claims', '', true); PERFORM set_config('request.jwt.claim.sub', '', true); PERFORM set_config('request.jwt.claim.role', '', true);
    SELECT count(*) INTO n FROM public.audit_logs WHERE created_at >= now() - interval '5 minutes' AND action IN ('meter.visibility_mode','meter_access.granted','meter_access.updated') AND entity_id IN (v_m1, v_vs);
    v_res := v_res || jsonb_build_object('test','25 Jede Änderung steht im Protokoll','ok', n >= 4,'detail', n);
    SELECT count(*) INTO n FROM public.meter_visibility_guard();
    v_res := v_res || jsonb_build_object('test','26 Vollständigkeitsprüfung (Tabellen, Ansichten, Funktionen)','ok', n = 0,'detail', n);
    RAISE EXCEPTION 'meter_visibility_selftest_rollback';
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    IF v_err <> 'meter_visibility_selftest_rollback' THEN
      v_res := v_res || jsonb_build_object('test','Abbruch','ok', false,'detail', v_err);
    END IF;
  END;
  RESET ROLE;
  RETURN v_res;
END
 $selftest$;
REVOKE ALL ON FUNCTION public.meter_visibility_selftest() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meter_visibility_selftest() TO service_role;
