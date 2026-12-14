-- v1.70.0 Zähler-Sichtbarkeit: Live-Werte der Gateways.
-- Die Momentaufnahme je Gateway enthält alle Sensorwerte in einem Feld. Nutzer ohne Admin-Recht
-- lesen sie deshalb nicht mehr direkt, sondern über readable_sensor_snapshots (gefiltert).
SET LOCAL lock_timeout = '8s';

DROP POLICY IF EXISTS meter_visibility ON public.gateway_sensor_snapshots;
CREATE POLICY meter_visibility ON public.gateway_sensor_snapshots AS RESTRICTIVE FOR ALL TO authenticated
  USING ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR public.partner_has_tenant_access((SELECT auth.uid()), tenant_id))
  WITH CHECK ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR public.partner_has_tenant_access((SELECT auth.uid()), tenant_id));

CREATE OR REPLACE FUNCTION public.readable_sensor_snapshots(_ids uuid[], _since timestamptz DEFAULT NULL)
RETURNS TABLE(location_integration_id uuid, sensors jsonb, fetched_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT s.location_integration_id,
         CASE WHEN lvl.l = 'all'
                OR (lvl.l = 'tenant_admin' AND s.tenant_id = public.get_user_tenant_id())
                OR public.partner_has_tenant_access(auth.uid(), s.tenant_id)
              THEN s.sensors
              ELSE coalesce((
                SELECT jsonb_agg(e.v)
                FROM jsonb_array_elements(CASE WHEN jsonb_typeof(s.sensors) = 'array' THEN s.sensors ELSE '[]'::jsonb END) AS e(v)
                WHERE EXISTS (
                  SELECT 1 FROM public.meters m
                  JOIN public.readable_meter_windows() w ON w.meter_id = m.id
                  WHERE m.location_integration_id = s.location_integration_id
                    AND m.sensor_uuid IS NOT NULL
                    AND now() >= w.valid_from AND now() < w.valid_to
                    AND lower(m.sensor_uuid) = lower(coalesce(e.v->>'id', e.v->>'uuid')))), '[]'::jsonb)
         END,
         s.fetched_at
  FROM public.gateway_sensor_snapshots s
  CROSS JOIN (SELECT public.meter_access_level() AS l) lvl
  WHERE s.location_integration_id = ANY(_ids)
    AND (_since IS NULL OR s.fetched_at >= _since)
    AND lvl.l <> 'none'
    AND (lvl.l = 'all'
         OR s.tenant_id = public.get_user_tenant_id()
         OR public.partner_has_tenant_access(auth.uid(), s.tenant_id))
$fn$;
REVOKE ALL ON FUNCTION public.readable_sensor_snapshots(uuid[], timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.readable_sensor_snapshots(uuid[], timestamptz) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.meter_visibility_guard()
RETURNS TABLE(kind text, name text, problem text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  WITH tabs AS (
    SELECT c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions,
           CASE WHEN c.relname IN ('meters','gateway_sensor_snapshots') THEN true
                ELSE EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'meter_id' AND NOT a.attisdropped) END AS has_meter
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r','p','v','m')
  ),
  cmds(cmd) AS (VALUES ('SELECT'),('INSERT'),('UPDATE'),('DELETE'))
  SELECT 'table', t.relname::text, 'RLS ist nicht eingeschaltet'
  FROM tabs t
  WHERE t.has_meter AND t.relkind IN ('r','p') AND NOT t.relrowsecurity
    AND NOT EXISTS (SELECT 1 FROM public.meter_visibility_guard_exemptions e WHERE e.kind = 'table' AND e.name = t.relname)
  UNION ALL
  SELECT 'table', t.relname::text, 'keine RESTRICTIVE-Regel mit Zählerprüfung für ' || c.cmd
  FROM tabs t CROSS JOIN cmds c
  WHERE t.has_meter AND t.relkind IN ('r','p') AND t.relrowsecurity
    AND NOT EXISTS (SELECT 1 FROM public.meter_visibility_guard_exemptions e WHERE e.kind = 'table' AND e.name = t.relname)
    AND EXISTS (SELECT 1 FROM pg_policies p
                WHERE p.schemaname = 'public' AND p.tablename = t.relname AND p.permissive = 'PERMISSIVE'
                  AND p.cmd IN ('ALL', c.cmd)
                  AND p.roles && ARRAY['public','anon','authenticated']::name[])
    AND NOT EXISTS (SELECT 1 FROM pg_policies p
                    WHERE p.schemaname = 'public' AND p.tablename = t.relname AND p.permissive = 'RESTRICTIVE'
                      AND p.cmd IN ('ALL', c.cmd)
                      AND p.roles @> ARRAY['authenticated']::name[]
                      AND (p.roles @> ARRAY['anon']::name[]
                           OR NOT EXISTS (SELECT 1 FROM pg_policies q
                                          WHERE q.schemaname = 'public' AND q.tablename = t.relname AND q.permissive = 'PERMISSIVE'
                                            AND q.cmd IN ('ALL', c.cmd) AND q.roles && ARRAY['public','anon']::name[]))
                      AND concat(p.qual, ' ', p.with_check) ~ '(readable_meter_windows|can_read_meter|meter_access_level)')
  UNION ALL
  SELECT 'view', t.relname::text, 'Ansicht läuft nicht mit den Rechten des Aufrufers (security_invoker)'
  FROM tabs t
  WHERE t.has_meter AND t.relkind IN ('v','m')
    AND NOT (coalesce(t.reloptions, '{}') && ARRAY['security_invoker=on','security_invoker=true'])
    AND (has_table_privilege('authenticated', t.oid, 'SELECT') OR has_table_privilege('anon', t.oid, 'SELECT'))
  UNION ALL
  SELECT 'function', p.oid::regprocedure::text, 'SECURITY DEFINER ohne Zählerprüfung im Funktionstext'
  FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace AND p.prokind = 'f' AND p.prosecdef
    AND p.prorettype <> 'trigger'::regtype
    AND (has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE'))
    AND p.prosrc ~* '(meter_id|\mmeters\M|meter_power|meter_readings|meter_period|meter_daily|meter_weekly|meter_monthly|meter_cumulative|sensor_readings|pv_actual_hourly)'
    AND p.prosrc !~ '(can_read_meter|readable_meter_windows|meter_read_scope_|_meter_windows|meter_access_level|can_manage_meter_access)'
    AND NOT EXISTS (SELECT 1 FROM public.meter_visibility_guard_exemptions e WHERE e.kind = 'function' AND e.name = p.proname)
$fn$;

DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(g.kind || ' ' || g.name || ': ' || g.problem, E'\n') INTO v FROM public.meter_visibility_guard() g;
  IF v IS NOT NULL THEN RAISE EXCEPTION E'meter visibility guard:\n%', v; END IF;
END $$;
