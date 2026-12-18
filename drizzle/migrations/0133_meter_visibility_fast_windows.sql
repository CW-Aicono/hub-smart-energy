-- v1.70.0 Zähler-Sichtbarkeit: schnellere Zeitraum-Prüfung.
-- Zähler ohne Zeitraum werden über eine Menge geprüft, nur Zähler mit Zeitraum je Zeile gegen ihre wenigen Fenster.
SET LOCAL lock_timeout = '8s';

CREATE OR REPLACE FUNCTION public.readable_meter_windows_unlimited()
RETURNS TABLE(meter_id uuid) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT DISTINCT w.meter_id FROM public._meter_windows(NULL) w
  WHERE w.from_date = '-infinity'::date AND w.to_date = 'infinity'::date
$fn$;

CREATE OR REPLACE FUNCTION public.readable_meter_windows_limited()
RETURNS TABLE(meter_id uuid, valid_from timestamptz, valid_to timestamptz, from_date date, to_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT w.meter_id,
         CASE WHEN w.from_date = '-infinity'::date THEN '-infinity'::timestamptz
              ELSE (w.from_date::timestamp AT TIME ZONE 'Europe/Berlin') END,
         CASE WHEN w.to_date = 'infinity'::date THEN 'infinity'::timestamptz
              ELSE ((w.to_date + 1)::timestamp AT TIME ZONE 'Europe/Berlin') END,
         w.from_date, w.to_date
  FROM public._meter_windows(NULL) w
  WHERE w.from_date <> '-infinity'::date OR w.to_date <> 'infinity'::date
$fn$;
REVOKE ALL ON FUNCTION public.readable_meter_windows_unlimited() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.readable_meter_windows_limited() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.readable_meter_windows_unlimited() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.readable_meter_windows_limited() TO anon, authenticated, service_role;

-- 6. RESTRICTIVE-Regeln je Tabelle ---------------------------------------------------
DO $$
DECLARE
  r record; v_t text; v_time text; v_has_tenant boolean; v_expr text; v_col text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('meter_readings','meter_id','date','reading_date'),
    ('meter_power_readings','meter_id','ts','recorded_at'),
    ('meter_power_readings_5min','meter_id','ts','bucket'),
    ('meter_power_readings_5min_legacy','meter_id','ts','bucket'),
    ('meter_power_readings_5min_bridge','meter_id','ts','bucket'),
    ('meter_power_readings_hourly','meter_id','ts','bucket'),
    ('meter_period_totals','meter_id','period','period_start'),
    ('meter_period_totals_loxone_repair_backup_20260617','meter_id','none',NULL),
    ('meter_daily_totals_mv','meter_id','date','bucket_start'),
    ('meter_weekly_totals','meter_id','week','bucket_start'),
    ('meter_monthly_totals','meter_id','month','bucket_start'),
    ('meter_cumulative_readings','meter_id','ts','reading_at'),
    ('meter_cumulative_readings_bridge','meter_id','ts','reading_at'),
    ('meter_loxone_daily_snapshots','meter_id','date','snapshot_date'),
    ('sensor_readings_raw','meter_id','ts','recorded_at'),
    ('sensor_readings_5min','meter_id','ts','bucket'),
    ('sensor_readings_hourly','meter_id','ts','bucket'),
    ('sensor_readings_daily','meter_id','date','bucket'),
    ('sensor_readings_monthly','meter_id','month','bucket'),
    ('pv_actual_hourly','meter_id','ts','hour_start'),
    ('tenant_electricity_readings','meter_id','date','reading_date'),
    ('tenant_electricity_tenant_meters','meter_id','none',NULL),
    ('alert_rules','meter_id','none',NULL),
    ('energy_prices','meter_id','none',NULL),
    ('gateway_device_entities','meter_id','none',NULL),
    ('community_assets','meter_id','none',NULL),
    ('ppa_consumption_meters','meter_id','none',NULL),
    ('simulation_meter_state','meter_id','none',NULL),
    ('smart_meter_consents','meter_id','none',NULL),
    ('virtual_meter_sources','virtual_meter_id','none',NULL)
  ) AS x(tbl, col, kind, tcol)
  LOOP
    IF to_regclass('public.' || quote_ident(r.tbl)) IS NULL THEN CONTINUE; END IF;
    v_t := quote_ident(r.tbl);
    v_col := v_t || '.' || quote_ident(r.col);
    SELECT EXISTS (SELECT 1 FROM information_schema.columns c
                   WHERE c.table_schema = 'public' AND c.table_name = r.tbl AND c.column_name = 'tenant_id')
      INTO v_has_tenant;
    v_time := CASE r.kind
      WHEN 'ts' THEN format('%1$s.%2$I >= w.valid_from AND %1$s.%2$I < w.valid_to', v_t, r.tcol)
      WHEN 'date' THEN format('%1$s.%2$I >= w.from_date AND %1$s.%2$I <= w.to_date', v_t, r.tcol)
      WHEN 'week' THEN format('%1$s.%2$I >= w.from_date AND (%1$s.%2$I + 6) <= w.to_date', v_t, r.tcol)
      WHEN 'month' THEN format('%1$s.%2$I >= w.from_date AND ((%1$s.%2$I + interval ''1 month'')::date - 1) <= w.to_date', v_t, r.tcol)
      WHEN 'period' THEN format('%1$s.%2$I >= w.from_date AND (CASE %1$s.period_type WHEN ''day'' THEN %1$s.%2$I WHEN ''month'' THEN ((%1$s.%2$I + interval ''1 month'')::date - 1) WHEN ''year'' THEN ((%1$s.%2$I + interval ''1 year'')::date - 1) ELSE ''infinity''::date END) <= w.to_date', v_t, r.tcol)
      ELSE NULL END;
    v_expr := '((SELECT public.meter_access_level()) = ''all'''
      || CASE WHEN v_has_tenant THEN format(' OR ((SELECT public.meter_access_level()) = ''tenant_admin'' AND %s.tenant_id = (SELECT public.get_user_tenant_id()))', v_t) ELSE '' END
      || format(' OR %s IS NULL', v_col)
      || CASE WHEN v_time IS NULL
           THEN format(' OR %s IN (SELECT w.meter_id FROM public.readable_meter_windows() w))', v_col)
           ELSE format(' OR %1$s IN (SELECT u.meter_id FROM public.readable_meter_windows_unlimited() u) OR EXISTS (SELECT 1 FROM public.readable_meter_windows_limited() w WHERE w.meter_id = %1$s AND %2$s))', v_col, v_time) END;
    EXECUTE format('ALTER TABLE public.%s ENABLE ROW LEVEL SECURITY', v_t);
    EXECUTE format('DROP POLICY IF EXISTS meter_visibility ON public.%s', v_t);
    EXECUTE format('CREATE POLICY meter_visibility ON public.%s AS RESTRICTIVE FOR ALL TO anon, authenticated USING (%s) WITH CHECK (%s)', v_t, v_expr, v_expr);
  END LOOP;
END $$;


DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(g.kind || ' ' || g.name || ': ' || g.problem, E'\n') INTO v FROM public.meter_visibility_guard() g;
  IF v IS NOT NULL THEN RAISE EXCEPTION E'meter visibility guard:\n%', v; END IF;
END $$;
