-- v1.70.0 Zähler-Sichtbarkeit je Benutzer (Konzept v3).
-- Wiederholbar: alle Objekte mit IF NOT EXISTS / CREATE OR REPLACE / DROP POLICY IF EXISTS.
SET LOCAL lock_timeout = '8s';

-- 1. Sichtbarkeitsmodus am Zähler -------------------------------------------------
ALTER TABLE public.meters ADD COLUMN IF NOT EXISTS visibility_mode text NOT NULL DEFAULT 'all';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'meters_visibility_mode_check') THEN
    ALTER TABLE public.meters ADD CONSTRAINT meters_visibility_mode_check CHECK (visibility_mode IN ('all','restricted'));
  END IF;
END $$;

-- 2. Freigaben je Benutzer ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_meter_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  meter_id uuid NOT NULL REFERENCES public.meters(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  valid_from date,
  valid_to date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_meter_access_unique UNIQUE (meter_id, user_id),
  CONSTRAINT user_meter_access_range CHECK (valid_from IS NULL OR valid_to IS NULL OR valid_from <= valid_to)
);
CREATE INDEX IF NOT EXISTS user_meter_access_user_idx ON public.user_meter_access (user_id, meter_id);
CREATE INDEX IF NOT EXISTS user_meter_access_tenant_idx ON public.user_meter_access (tenant_id);
REVOKE ALL ON public.user_meter_access FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.user_meter_access TO authenticated;
GRANT ALL ON public.user_meter_access TO service_role;
ALTER TABLE public.user_meter_access ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.meter_visibility_guard_exemptions (
  kind text NOT NULL CHECK (kind IN ('table','function')),
  name text NOT NULL,
  reason text NOT NULL,
  PRIMARY KEY (kind, name)
);
REVOKE ALL ON public.meter_visibility_guard_exemptions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.meter_visibility_guard_exemptions TO service_role;
ALTER TABLE public.meter_visibility_guard_exemptions ENABLE ROW LEVEL SECURITY;
INSERT INTO public.meter_visibility_guard_exemptions (kind, name, reason) VALUES
  ('table','tenant_electricity_tenants','Mieterstammdaten mit eigenen Regeln; Selbstverknüpfung per E-Mail muss vor der Freigabe möglich sein; enthält keine Messwerte'),
  ('table','user_meter_access','Freigabetabelle selbst; Lesen nur eigene Zeilen oder Verwalter, Schreiben nur über RPC'),
  ('function','convert_building_to_floor','Prüft _can_restructure_location; gibt keine Zählerdaten zurück'),
  ('function','charge_point_merge_meter_stats','Prüft can_admin_charge_point; nur Verwalter'),
  ('function','charge_point_merge_preview','Prüft can_admin_charge_point; nur Verwalter'),
  ('function','merge_charge_point_into_station','Prüft can_admin_charge_point; nur Verwalter'),
  ('function','meter_is_virtual','Gibt nur zurück, ob ein Zähler ein virtueller Zähler ist; keine Messwerte')
ON CONFLICT (kind, name) DO UPDATE SET reason = EXCLUDED.reason;

-- 3. Kernfunktionen ---------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.meter_scope_internal()
RETURNS boolean LANGUAGE sql STABLE SET search_path TO 'public' AS $fn$
  SELECT coalesce(auth.role(), '') = 'service_role'
      OR (auth.uid() IS NULL
          AND coalesce(auth.role(), '') NOT IN ('anon','authenticated')
          AND session_user NOT IN ('authenticator'))
$fn$;

CREATE OR REPLACE FUNCTION public.meter_access_level()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT CASE
    WHEN public.meter_scope_internal() THEN 'all'
    WHEN auth.uid() IS NULL THEN 'none'
    WHEN EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role::text IN ('super_admin','portal_technical')) THEN 'all'
    WHEN EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role::text = 'admin')
         AND public.get_user_tenant_id() IS NOT NULL THEN 'tenant_admin'
    ELSE 'scoped'
  END
$fn$;

CREATE OR REPLACE FUNCTION public.can_manage_meter_access(_tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT public.meter_scope_internal()
      OR (auth.uid() IS NOT NULL AND (
            (public.has_role(auth.uid(), 'admin'::public.app_role) AND public.get_user_tenant_id() = _tenant_id)
            OR public.can_portal_write(auth.uid(), 'technical')))
$fn$;

CREATE OR REPLACE FUNCTION public.meter_is_virtual(_meter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT EXISTS (SELECT 1 FROM public.virtual_meter_sources v WHERE v.virtual_meter_id = _meter_id)
$fn$;

-- Einzige Stelle, die festlegt, welche Zähler der Aufrufer in welchem Zeitraum lesen darf.
CREATE OR REPLACE FUNCTION public._meter_windows(_ids uuid[])
RETURNS TABLE(meter_id uuid, from_date date, to_date date)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
#variable_conflict use_column
DECLARE
  v_uid uuid := auth.uid();
  v_level text := public.meter_access_level();
  v_tenant uuid;
  v_today date := (now() AT TIME ZONE 'Europe/Berlin')::date;
BEGIN
  IF v_level = 'none' THEN RETURN; END IF;
  IF v_level = 'all' THEN
    RETURN QUERY SELECT m.id, '-infinity'::date, 'infinity'::date FROM public.meters m
                 WHERE _ids IS NULL OR m.id = ANY(_ids);
    RETURN;
  END IF;
  v_tenant := public.get_user_tenant_id();
  IF v_level = 'tenant_admin' THEN
    RETURN QUERY
      SELECT m.id, '-infinity'::date, 'infinity'::date FROM public.meters m
      WHERE (_ids IS NULL OR m.id = ANY(_ids))
        AND (m.tenant_id = v_tenant
             OR m.tenant_id IN (SELECT tn.id FROM public.partner_members pm
                                JOIN public.tenants tn ON tn.partner_id = pm.partner_id
                                WHERE pm.user_id = v_uid));
    RETURN;
  END IF;
  RETURN QUERY
  WITH RECURSIVE base AS (
    SELECT m.id AS mid, '-infinity'::date AS f, 'infinity'::date AS t
    FROM public.meters m
    WHERE v_tenant IS NOT NULL AND m.tenant_id = v_tenant AND m.visibility_mode = 'all'
    UNION ALL
    SELECT m.id, '-infinity'::date, 'infinity'::date
    FROM public.partner_members pm
    JOIN public.tenants tn ON tn.partner_id = pm.partner_id
    JOIN public.meters m ON m.tenant_id = tn.id
    WHERE pm.user_id = v_uid
    UNION ALL
    SELECT a.meter_id, coalesce(a.valid_from, '-infinity'::date), coalesce(a.valid_to, 'infinity'::date)
    FROM public.user_meter_access a
    JOIN public.meters m ON m.id = a.meter_id AND m.tenant_id = a.tenant_id
    WHERE a.user_id = v_uid AND a.tenant_id = v_tenant
      AND (a.valid_from IS NULL OR a.valid_from <= v_today)
      AND (a.valid_to IS NULL OR v_today <= a.valid_to)
    UNION ALL
    SELECT x.mid, coalesce(tet.move_in_date, '-infinity'::date), coalesce(tet.move_out_date, 'infinity'::date)
    FROM public.tenant_electricity_tenants tet
    CROSS JOIN LATERAL (
      SELECT tet.meter_id AS mid WHERE tet.meter_id IS NOT NULL
      UNION
      SELECT tm.meter_id FROM public.tenant_electricity_tenant_meters tm WHERE tm.tenant_electricity_tenant_id = tet.id
    ) x
    WHERE tet.auth_user_id = v_uid AND tet.status = 'active'
      AND (tet.move_in_date IS NULL OR tet.move_in_date <= v_today)
      AND (tet.move_out_date IS NULL OR v_today <= tet.move_out_date)
  ),
  dedup AS (
    SELECT DISTINCT b.mid, b.f, b.t FROM base b
    WHERE NOT ((b.f <> '-infinity'::date OR b.t <> 'infinity'::date)
               AND EXISTS (SELECT 1 FROM base u WHERE u.mid = b.mid AND u.f = '-infinity'::date AND u.t = 'infinity'::date))
  ),
  edges AS (
    SELECT v.virtual_meter_id AS vid, v.source_meter_id AS sid
    FROM public.virtual_meter_sources v WHERE v.source_meter_id IS NOT NULL
    UNION
    SELECT v.virtual_meter_id, m.id FROM public.virtual_meter_sources v
    JOIN public.meters m ON m.source_charge_point_id = v.source_charge_point_id
    WHERE v.source_charge_point_id IS NOT NULL
    UNION
    SELECT v.virtual_meter_id, m.id FROM public.virtual_meter_sources v
    JOIN public.charge_points cp ON cp.group_id = v.source_charge_point_group_id
    JOIN public.meters m ON m.source_charge_point_id = cp.id
    WHERE v.source_charge_point_group_id IS NOT NULL
    UNION
    SELECT v.virtual_meter_id, m.id FROM public.virtual_meter_sources v
    JOIN public.meters vm ON vm.id = v.virtual_meter_id
    JOIN public.meters m ON m.tenant_id = vm.tenant_id AND m.source_charge_point_id IS NOT NULL
    WHERE v.source_all_charge_points IS TRUE
  ),
  src AS (
    SELECT e.vid, e.sid FROM edges e
    UNION
    SELECT s.vid, e.sid FROM src s JOIN edges e ON e.vid = s.sid
  ),
  hull AS (SELECT d.mid, min(d.f) AS f, max(d.t) AS t FROM dedup d GROUP BY d.mid),
  blocked AS (SELECT DISTINCT s.vid FROM src s WHERE NOT EXISTS (SELECT 1 FROM hull h WHERE h.mid = s.sid)),
  clip AS (SELECT s.vid, max(h.f) AS f, min(h.t) AS t FROM src s JOIN hull h ON h.mid = s.sid GROUP BY s.vid)
  SELECT d.mid,
         greatest(d.f, coalesce(c.f, '-infinity'::date)),
         least(d.t, coalesce(c.t, 'infinity'::date))
  FROM dedup d
  LEFT JOIN clip c ON c.vid = d.mid
  WHERE NOT EXISTS (SELECT 1 FROM blocked b WHERE b.vid = d.mid)
    AND (_ids IS NULL OR d.mid = ANY(_ids))
    AND greatest(d.f, coalesce(c.f, '-infinity'::date)) <= least(d.t, coalesce(c.t, 'infinity'::date));
END $fn$;

CREATE OR REPLACE FUNCTION public.readable_meter_windows()
RETURNS TABLE(meter_id uuid, valid_from timestamptz, valid_to timestamptz, from_date date, to_date date, bounded boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT w.meter_id,
         CASE WHEN w.from_date = '-infinity'::date THEN '-infinity'::timestamptz
              ELSE (w.from_date::timestamp AT TIME ZONE 'Europe/Berlin') END,
         CASE WHEN w.to_date = 'infinity'::date THEN 'infinity'::timestamptz
              ELSE ((w.to_date + 1)::timestamp AT TIME ZONE 'Europe/Berlin') END,
         w.from_date, w.to_date,
         (w.from_date <> '-infinity'::date OR w.to_date <> 'infinity'::date)
  FROM public._meter_windows(NULL) w
$fn$;

CREATE OR REPLACE FUNCTION public.readable_meter_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT DISTINCT w.meter_id FROM public._meter_windows(NULL) w
$fn$;

CREATE OR REPLACE FUNCTION public.readable_meter_windows_bounded()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT EXISTS (SELECT 1 FROM public._meter_windows(NULL) w
                 WHERE w.from_date <> '-infinity'::date OR w.to_date <> 'infinity'::date)
$fn$;

-- Gemeinsame Prüffunktion: liest Tenant und Modus des Zählers selbst.
CREATE OR REPLACE FUNCTION public.can_read_meter(_meter_id uuid, _at timestamptz DEFAULT NULL)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT _meter_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public._meter_windows(ARRAY[_meter_id]) w
    WHERE _at IS NULL
       OR ((w.from_date = '-infinity'::date OR _at >= (w.from_date::timestamp AT TIME ZONE 'Europe/Berlin'))
           AND (w.to_date = 'infinity'::date OR _at < ((w.to_date + 1)::timestamp AT TIME ZONE 'Europe/Berlin'))))
$fn$;

CREATE OR REPLACE FUNCTION public.meter_read_scope_dates(_ids uuid[], _from date, _to date)
RETURNS TABLE(scope_ids uuid[], scope_from date, scope_to date, scope_bounded boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
#variable_conflict use_column
BEGIN
  IF _ids IS NULL OR cardinality(_ids) = 0 THEN RETURN; END IF;
  IF public.meter_access_level() = 'all' THEN
    RETURN QUERY SELECT _ids, _from, _to, false; RETURN;
  END IF;
  RETURN QUERY
  WITH w AS (SELECT * FROM public._meter_windows(_ids))
  SELECT array_agg(DISTINCT w.meter_id), _from, _to, false
  FROM w WHERE w.from_date = '-infinity'::date AND w.to_date = 'infinity'::date
  HAVING count(*) > 0
  UNION ALL
  SELECT ARRAY[w.meter_id], greatest(_from, w.from_date), least(_to, w.to_date), true
  FROM w
  WHERE (w.from_date <> '-infinity'::date OR w.to_date <> 'infinity'::date)
    AND greatest(_from, w.from_date) <= least(_to, w.to_date);
END $fn$;

CREATE OR REPLACE FUNCTION public.meter_read_scope_ts(_ids uuid[], _from timestamptz, _to timestamptz)
RETURNS TABLE(scope_ids uuid[], scope_from timestamptz, scope_to timestamptz, scope_bounded boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
#variable_conflict use_column
BEGIN
  IF _ids IS NULL OR cardinality(_ids) = 0 THEN RETURN; END IF;
  IF public.meter_access_level() = 'all' THEN
    RETURN QUERY SELECT _ids, _from, _to, false; RETURN;
  END IF;
  RETURN QUERY
  WITH w AS (
    SELECT x.meter_id, x.from_date, x.to_date,
           CASE WHEN x.from_date = '-infinity'::date THEN '-infinity'::timestamptz
                ELSE (x.from_date::timestamp AT TIME ZONE 'Europe/Berlin') END AS f,
           CASE WHEN x.to_date = 'infinity'::date THEN 'infinity'::timestamptz
                ELSE ((x.to_date + 1)::timestamp AT TIME ZONE 'Europe/Berlin') - interval '1 microsecond' END AS t
    FROM public._meter_windows(_ids) x)
  SELECT array_agg(DISTINCT w.meter_id), _from, _to, false
  FROM w WHERE w.from_date = '-infinity'::date AND w.to_date = 'infinity'::date
  HAVING count(*) > 0
  UNION ALL
  SELECT ARRAY[w.meter_id], greatest(_from, w.f), least(_to, w.t), true
  FROM w
  WHERE (w.from_date <> '-infinity'::date OR w.to_date <> 'infinity'::date)
    AND greatest(_from, w.f) <= least(_to, w.t);
END $fn$;

REVOKE ALL ON FUNCTION public._meter_windows(uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._meter_windows(uuid[]) TO service_role;
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.meter_scope_internal()', 'public.meter_access_level()', 'public.can_manage_meter_access(uuid)',
    'public.meter_is_virtual(uuid)', 'public.readable_meter_windows()', 'public.readable_meter_ids()',
    'public.readable_meter_windows_bounded()', 'public.can_read_meter(uuid, timestamptz)',
    'public.meter_read_scope_dates(uuid[], date, date)', 'public.meter_read_scope_ts(uuid[], timestamptz, timestamptz)']
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', f);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated, service_role', f);
  END LOOP;
END $$;

-- 4. Freigabetabelle: Lesen, Prüfung, Audit ------------------------------------------
DROP POLICY IF EXISTS "Read own or managed meter access" ON public.user_meter_access;
CREATE POLICY "Read own or managed meter access" ON public.user_meter_access
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)) AND tenant_id = (SELECT public.get_user_tenant_id()))
    OR (SELECT public.can_portal_write((SELECT auth.uid()), 'technical'))
  );

CREATE OR REPLACE FUNCTION public.user_meter_access_validate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v_meter_tenant uuid; v_user_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_meter_tenant FROM public.meters WHERE id = NEW.meter_id;
  SELECT tenant_id INTO v_user_tenant FROM public.profiles WHERE user_id = NEW.user_id;
  IF v_meter_tenant IS NULL OR v_meter_tenant IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'meter_access_tenant_mismatch_meter' USING ERRCODE = '23514';
  END IF;
  IF v_user_tenant IS NULL OR v_user_tenant IS DISTINCT FROM NEW.tenant_id THEN
    RAISE EXCEPTION 'meter_access_tenant_mismatch_user' USING ERRCODE = '23514';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS user_meter_access_validate_trg ON public.user_meter_access;
CREATE TRIGGER user_meter_access_validate_trg BEFORE INSERT OR UPDATE ON public.user_meter_access
  FOR EACH ROW EXECUTE FUNCTION public.user_meter_access_validate();

CREATE OR REPLACE FUNCTION public.user_meter_access_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r public.user_meter_access%ROWTYPE; v_name text; v_email text;
BEGIN
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  SELECT name INTO v_name FROM public.meters WHERE id = r.meter_id;
  SELECT email INTO v_email FROM public.profiles WHERE user_id = r.user_id;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), r.tenant_id,
    CASE TG_OP WHEN 'INSERT' THEN 'meter_access.granted' WHEN 'UPDATE' THEN 'meter_access.updated' ELSE 'meter_access.revoked' END,
    'meter', r.meter_id, v_name,
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN jsonb_build_object('valid_from', OLD.valid_from, 'valid_to', OLD.valid_to) END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN jsonb_build_object('valid_from', NEW.valid_from, 'valid_to', NEW.valid_to) END,
    jsonb_build_object('user_id', r.user_id, 'user_email', v_email));
  RETURN NULL;
END $fn$;
DROP TRIGGER IF EXISTS user_meter_access_audit_trg ON public.user_meter_access;
CREATE TRIGGER user_meter_access_audit_trg AFTER INSERT OR UPDATE OR DELETE ON public.user_meter_access
  FOR EACH ROW EXECUTE FUNCTION public.user_meter_access_audit();

CREATE OR REPLACE FUNCTION public.meters_visibility_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.visibility_mode <> 'all' AND NOT public.can_manage_meter_access(NEW.tenant_id) THEN
      RAISE EXCEPTION 'meter_visibility_forbidden' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.visibility_mode IS DISTINCT FROM OLD.visibility_mode THEN
    IF NOT public.can_manage_meter_access(OLD.tenant_id) THEN
      RAISE EXCEPTION 'meter_visibility_forbidden' USING ERRCODE = '42501';
    END IF;
    INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after)
    VALUES (auth.uid(), NEW.tenant_id, 'meter.visibility_mode', 'meter', NEW.id, NEW.name,
      jsonb_build_object('visibility_mode', OLD.visibility_mode), jsonb_build_object('visibility_mode', NEW.visibility_mode));
  END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS meters_visibility_guard_trg ON public.meters;
CREATE TRIGGER meters_visibility_guard_trg BEFORE INSERT OR UPDATE OF visibility_mode ON public.meters
  FOR EACH ROW EXECUTE FUNCTION public.meters_visibility_guard();

-- 5. Freigaben nur über diese Funktionen -----------------------------------------------
CREATE OR REPLACE FUNCTION public.set_meter_visibility(p_meter_id uuid, p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE m public.meters%ROWTYPE;
BEGIN
  IF p_mode IS NULL OR p_mode NOT IN ('all','restricted') THEN
    RAISE EXCEPTION 'invalid_mode' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO m FROM public.meters WHERE id = p_meter_id;
  IF m.id IS NULL OR NOT public.can_manage_meter_access(m.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.meters SET visibility_mode = p_mode WHERE id = p_meter_id AND visibility_mode IS DISTINCT FROM p_mode;
  RETURN jsonb_build_object('meter_id', p_meter_id, 'visibility_mode', p_mode, 'changed', m.visibility_mode IS DISTINCT FROM p_mode);
END $fn$;

CREATE OR REPLACE FUNCTION public.set_user_meter_access(p_meter_id uuid, p_user_id uuid, p_valid_from date DEFAULT NULL, p_valid_to date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE m public.meters%ROWTYPE; v_id uuid;
BEGIN
  SELECT * INTO m FROM public.meters WHERE id = p_meter_id;
  IF m.id IS NULL OR NOT public.can_manage_meter_access(m.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_valid_from IS NOT NULL AND p_valid_to IS NOT NULL AND p_valid_from > p_valid_to THEN
    RAISE EXCEPTION 'invalid_range' USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.user_meter_access (tenant_id, meter_id, user_id, valid_from, valid_to, created_by)
  VALUES (m.tenant_id, p_meter_id, p_user_id, p_valid_from, p_valid_to, auth.uid())
  ON CONFLICT (meter_id, user_id) DO UPDATE
    SET valid_from = EXCLUDED.valid_from, valid_to = EXCLUDED.valid_to
    WHERE (public.user_meter_access.valid_from, public.user_meter_access.valid_to)
          IS DISTINCT FROM (EXCLUDED.valid_from, EXCLUDED.valid_to)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('meter_id', p_meter_id, 'user_id', p_user_id, 'valid_from', p_valid_from, 'valid_to', p_valid_to, 'changed', v_id IS NOT NULL);
END $fn$;

CREATE OR REPLACE FUNCTION public.revoke_user_meter_access(p_meter_id uuid, p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE m public.meters%ROWTYPE; v_n integer;
BEGIN
  SELECT * INTO m FROM public.meters WHERE id = p_meter_id;
  IF m.id IS NULL OR NOT public.can_manage_meter_access(m.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  DELETE FROM public.user_meter_access WHERE meter_id = p_meter_id AND user_id = p_user_id;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN jsonb_build_object('meter_id', p_meter_id, 'user_id', p_user_id, 'removed', v_n);
END $fn$;

REVOKE ALL ON FUNCTION public.set_meter_visibility(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_user_meter_access(uuid, uuid, date, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_user_meter_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_meter_visibility(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_user_meter_access(uuid, uuid, date, date) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_user_meter_access(uuid, uuid) TO authenticated, service_role;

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
      || format(' OR (%s IN (SELECT w.meter_id FROM public.readable_meter_windows() w)', v_col)
      || CASE WHEN v_time IS NULL THEN ')' ELSE
           format(' AND (NOT (SELECT public.readable_meter_windows_bounded()) OR EXISTS (SELECT 1 FROM public.readable_meter_windows() w WHERE w.meter_id = %s AND %s))))', v_col, v_time) END;
    IF v_time IS NULL THEN v_expr := v_expr || ')'; END IF;
    EXECUTE format('ALTER TABLE public.%s ENABLE ROW LEVEL SECURITY', v_t);
    EXECUTE format('DROP POLICY IF EXISTS meter_visibility ON public.%s', v_t);
    EXECUTE format('CREATE POLICY meter_visibility ON public.%s AS RESTRICTIVE FOR ALL TO anon, authenticated USING (%s) WITH CHECK (%s)', v_t, v_expr, v_expr);
  END LOOP;
END $$;

DROP POLICY IF EXISTS meter_visibility_select ON public.meters;
DROP POLICY IF EXISTS meter_visibility_insert ON public.meters;
DROP POLICY IF EXISTS meter_visibility_update ON public.meters;
DROP POLICY IF EXISTS meter_visibility_delete ON public.meters;
CREATE POLICY meter_visibility_select ON public.meters AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR id IN (SELECT w.meter_id FROM public.readable_meter_windows() w)
      OR (visibility_mode = 'all' AND tenant_id = (SELECT public.get_user_tenant_id()) AND NOT public.meter_is_virtual(id)));
CREATE POLICY meter_visibility_insert ON public.meters AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR visibility_mode = 'all');
CREATE POLICY meter_visibility_update ON public.meters AS RESTRICTIVE FOR UPDATE TO anon, authenticated
  USING ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR id IN (SELECT w.meter_id FROM public.readable_meter_windows() w))
  WITH CHECK ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR id IN (SELECT w.meter_id FROM public.readable_meter_windows() w));
CREATE POLICY meter_visibility_delete ON public.meters AS RESTRICTIVE FOR DELETE TO anon, authenticated
  USING ((SELECT public.meter_access_level()) = 'all'
      OR ((SELECT public.meter_access_level()) = 'tenant_admin' AND tenant_id = (SELECT public.get_user_tenant_id()))
      OR id IN (SELECT w.meter_id FROM public.readable_meter_windows() w));

-- 7. SECURITY-DEFINER-Funktionen: bisheriger Inhalt wird intern, außen prüft ein Wrapper ----
DO $$
DECLARE
  r record; v_oid oid; v_uoid oid; v_un text; v_args text; v_res text; v_vol text; v_scope text; v_n integer;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('diagnose_meter_daily_values','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_daily_status','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_daily_totals','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_daily_totals_split_with_fallback','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_daily_totals_with_fallback','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_period_sums','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_period_sums_with_fallback','date','p_meter_ids','p_from_date','p_to_date',''),
    ('get_meter_totals_auto','date','p_meter_ids','p_from','p_to',''),
    ('get_power_readings_5min','ts','p_meter_ids','p_start','p_end',''),
    ('get_power_series_auto','ts','p_meter_ids','p_start','p_end',', p_max_points'),
    ('get_power_series_step','ts','p_meter_ids','p_start','p_end',', p_step_minutes'),
    ('latest_meter_cumulative','rename',NULL,NULL,NULL,''),
    ('get_location_main_meter','rename',NULL,NULL,NULL,'')
  ) AS x(fname, kind, idp, fromp, top, extra)
  LOOP
    v_un := r.fname || '__unscoped';
    SELECT count(*), min(p.oid) INTO v_n, v_uoid FROM pg_proc p
      WHERE p.pronamespace = 'public'::regnamespace AND p.proname = v_un;
    IF v_n = 0 THEN
      SELECT count(*), min(p.oid) INTO v_n, v_oid FROM pg_proc p
        WHERE p.pronamespace = 'public'::regnamespace AND p.proname = r.fname;
      IF v_n = 0 THEN CONTINUE; END IF;
      IF v_n <> 1 THEN RAISE EXCEPTION 'meter visibility: % has % overloads', r.fname, v_n; END IF;
      IF (SELECT prosrc FROM pg_proc WHERE oid = v_oid) ~ '(meter_read_scope_|__unscoped)' THEN
        RAISE EXCEPTION 'meter visibility: % is a wrapper but % is missing', r.fname, v_un;
      END IF;
      EXECUTE format('ALTER FUNCTION %s RENAME TO %I', v_oid::regprocedure, v_un);
      v_uoid := v_oid;
    END IF;
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', v_uoid::regprocedure);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', v_uoid::regprocedure);
    IF r.kind = 'rename' THEN CONTINUE; END IF;
    v_args := pg_get_function_arguments(v_uoid);
    v_res := pg_get_function_result(v_uoid);
    SELECT CASE p.provolatile WHEN 'v' THEN 'VOLATILE' ELSE 'STABLE' END INTO v_vol FROM pg_proc p WHERE p.oid = v_uoid;
    v_scope := CASE r.kind WHEN 'date' THEN 'meter_read_scope_dates' ELSE 'meter_read_scope_ts' END;
    EXECUTE format($w$
      CREATE OR REPLACE FUNCTION public.%1$I(%2$s) RETURNS %3$s
      LANGUAGE plpgsql %4$s SECURITY DEFINER SET search_path TO 'public' AS $body$
      DECLARE s record;
      BEGIN
        FOR s IN SELECT * FROM public.%5$I(%6$I, %7$I, %8$I) LOOP
          RETURN QUERY SELECT * FROM public.%9$I(s.scope_ids, s.scope_from, s.scope_to%10$s);
        END LOOP;
      END $body$
    $w$, r.fname, v_args, v_res, v_vol, v_scope, r.idp, r.fromp, r.top, v_un, r.extra);
    EXECUTE format('REVOKE ALL ON FUNCTION public.%I(%s) FROM PUBLIC, anon', r.fname, pg_get_function_identity_arguments(v_uoid));
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO authenticated, service_role', r.fname, pg_get_function_identity_arguments(v_uoid));
  END LOOP;
END $$;

-- Summen mit Zeitraum: Teilmonate und Teilwochen nur aus den Tageswerten im freigegebenen Zeitraum.
CREATE OR REPLACE FUNCTION public.get_meter_period_sums(p_meter_ids uuid[], p_from_date date, p_to_date date)
RETURNS TABLE(meter_id uuid, total_value double precision)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE s record;
BEGIN
  FOR s IN SELECT * FROM public.meter_read_scope_dates(p_meter_ids, p_from_date, p_to_date) LOOP
    IF s.scope_bounded THEN
      RETURN QUERY
        SELECT d.meter_id, SUM(d.total_value)::double precision
        FROM public.get_meter_daily_totals__unscoped(s.scope_ids, s.scope_from, s.scope_to) d
        GROUP BY d.meter_id;
    ELSE
      RETURN QUERY SELECT * FROM public.get_meter_period_sums__unscoped(s.scope_ids, s.scope_from, s.scope_to);
    END IF;
  END LOOP;
END $fn$;

CREATE OR REPLACE FUNCTION public.get_meter_totals_auto(p_meter_ids uuid[], p_from date, p_to date)
RETURNS TABLE(meter_id uuid, bucket_start date, granularity text, consumption_kwh numeric, export_kwh numeric, coverage_ratio numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE s record; v_days integer := (p_to - p_from) + 1; v_tenant uuid := public.get_user_tenant_id();
BEGIN
  FOR s IN SELECT * FROM public.meter_read_scope_dates(p_meter_ids, p_from, p_to) LOOP
    IF NOT s.scope_bounded OR v_days <= 1 THEN
      RETURN QUERY SELECT * FROM public.get_meter_totals_auto__unscoped(s.scope_ids, s.scope_from, s.scope_to);
    ELSE
      RETURN QUERY
        SELECT d.meter_id,
               CASE WHEN v_days <= 31 THEN d.bucket_start
                    WHEN v_days <= 180 THEN date_trunc('week', d.bucket_start)::date
                    ELSE date_trunc('month', d.bucket_start)::date END,
               CASE WHEN v_days <= 31 THEN 'day' WHEN v_days <= 180 THEN 'week' ELSE 'month' END::text,
               SUM(d.consumption_kwh)::numeric, SUM(d.export_kwh)::numeric, AVG(d.coverage_ratio)::numeric
        FROM public.meter_daily_totals_mv d
        WHERE d.tenant_id = v_tenant
          AND d.meter_id = ANY(s.scope_ids)
          AND d.bucket_start BETWEEN s.scope_from AND s.scope_to
        GROUP BY 1, 2
        ORDER BY 2;
    END IF;
  END LOOP;
END $fn$;

CREATE OR REPLACE FUNCTION public.latest_meter_cumulative(_meter_ids uuid[])
RETURNS TABLE(meter_id uuid, kwh_total double precision, reading_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT r.meter_id, r.kwh_total, r.reading_at
  FROM public.meter_read_scope_ts(_meter_ids, now(), now()) s
  CROSS JOIN LATERAL public.latest_meter_cumulative__unscoped(s.scope_ids) r
$fn$;
REVOKE ALL ON FUNCTION public.latest_meter_cumulative(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.latest_meter_cumulative(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_location_main_meter(p_location_id uuid)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT x.id FROM (SELECT public.get_location_main_meter__unscoped(p_location_id) AS id) x
  WHERE x.id IS NOT NULL AND public.can_read_meter(x.id)
$fn$;
REVOKE ALL ON FUNCTION public.get_location_main_meter(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_location_main_meter(uuid) TO authenticated, service_role;

-- PV-Istwerte je Standort/Tenant: nur lesbare Zähler fließen in die Summe.
CREATE OR REPLACE FUNCTION public.get_pv_actual_daily_sums(p_location_id uuid, p_from_date date, p_to_date date)
RETURNS TABLE(day date, actual_kwh double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date AS day,
         SUM(pah.actual_kwh)::double precision AS actual_kwh
  FROM public.pv_actual_hourly pah
  WHERE pah.location_id = p_location_id
    AND (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date >= p_from_date
    AND (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date <= p_to_date
    AND public.has_location_access(auth.uid(), pah.location_id)
    AND (pah.meter_id IS NULL OR (SELECT public.meter_access_level()) = 'all'
         OR EXISTS (SELECT 1 FROM public.readable_meter_windows() w
                    WHERE w.meter_id = pah.meter_id AND pah.hour_start >= w.valid_from AND pah.hour_start < w.valid_to))
  GROUP BY (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date
  ORDER BY day;
$fn$;

CREATE OR REPLACE FUNCTION public.get_pv_actual_daily_sums_all(p_tenant_id uuid, p_from_date date, p_to_date date)
RETURNS TABLE(day date, actual_kwh double precision)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date AS day,
         SUM(pah.actual_kwh)::double precision AS actual_kwh
  FROM public.pv_actual_hourly pah
  WHERE pah.tenant_id = p_tenant_id
    AND (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date >= p_from_date
    AND (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date <= p_to_date
    AND pah.tenant_id = public.get_user_tenant_id()
    AND (pah.meter_id IS NULL OR (SELECT public.meter_access_level()) = 'all'
         OR EXISTS (SELECT 1 FROM public.readable_meter_windows() w
                    WHERE w.meter_id = pah.meter_id AND pah.hour_start >= w.valid_from AND pah.hour_start < w.valid_to))
  GROUP BY (pah.hour_start AT TIME ZONE 'Europe/Berlin')::date
  ORDER BY day;
$fn$;

CREATE OR REPLACE FUNCTION public.get_pv_actual_hourly(p_location_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE(hour_start timestamptz, actual_kwh double precision, source text, coverage_minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT pah.hour_start,
         SUM(pah.actual_kwh)::double precision AS actual_kwh,
         CASE WHEN bool_or(pah.source <> 'aggregated_5min') THEN 'mixed' ELSE 'aggregated_5min' END AS source,
         MAX(pah.coverage_minutes)::integer AS coverage_minutes
  FROM public.pv_actual_hourly pah
  WHERE pah.location_id = p_location_id
    AND pah.hour_start >= p_from
    AND pah.hour_start < p_to
    AND public.has_location_access(auth.uid(), pah.location_id)
    AND (pah.meter_id IS NULL OR (SELECT public.meter_access_level()) = 'all'
         OR EXISTS (SELECT 1 FROM public.readable_meter_windows() w
                    WHERE w.meter_id = pah.meter_id AND pah.hour_start >= w.valid_from AND pah.hour_start < w.valid_to))
  GROUP BY pah.hour_start
  ORDER BY pah.hour_start;
$fn$;

CREATE OR REPLACE FUNCTION public.get_pv_actual_hourly_all(p_tenant_id uuid, p_from timestamptz, p_to timestamptz)
RETURNS TABLE(hour_start timestamptz, actual_kwh double precision, source text, coverage_minutes integer)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT pah.hour_start,
         SUM(pah.actual_kwh)::double precision AS actual_kwh,
         CASE WHEN bool_or(pah.source <> 'aggregated_5min') THEN 'mixed' ELSE 'aggregated_5min' END AS source,
         MAX(pah.coverage_minutes)::integer AS coverage_minutes
  FROM public.pv_actual_hourly pah
  WHERE pah.tenant_id = p_tenant_id
    AND pah.hour_start >= p_from
    AND pah.hour_start < p_to
    AND pah.tenant_id = public.get_user_tenant_id()
    AND (pah.meter_id IS NULL OR (SELECT public.meter_access_level()) = 'all'
         OR EXISTS (SELECT 1 FROM public.readable_meter_windows() w
                    WHERE w.meter_id = pah.meter_id AND pah.hour_start >= w.valid_from AND pah.hour_start < w.valid_to))
  GROUP BY pah.hour_start
  ORDER BY pah.hour_start;
$fn$;

-- Wartungsfunktionen: nur noch Server und Zeitplaner.
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT p.oid::regprocedure AS sig FROM pg_proc p
           WHERE p.pronamespace = 'public'::regnamespace
             AND p.proname IN ('aggregate_sensor_readings_5min','cleanup_meter_power_readings_5min','cleanup_sensor_readings_5min',
                               'cleanup_sensor_readings_raw','compact_meter_power_readings_15min','purge_meter_power_readings_retention',
                               'refresh_meter_daily_totals','refresh_meter_monthly_totals','refresh_meter_period_totals_5min',
                               'refresh_meter_weekly_totals','merge_duplicate_meter','find_duplicate_meters')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', r.sig);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', r.sig);
  END LOOP;
END $$;

-- 8. Vollständigkeitsprüfung -----------------------------------------------------------
CREATE OR REPLACE FUNCTION public.meter_visibility_guard()
RETURNS TABLE(kind text, name text, problem text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  WITH tabs AS (
    SELECT c.oid, c.relname, c.relkind, c.relrowsecurity, c.reloptions,
           CASE WHEN c.relname = 'meters' THEN true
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
                      AND p.roles @> ARRAY['anon','authenticated']::name[]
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
REVOKE ALL ON FUNCTION public.meter_visibility_guard() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.meter_visibility_guard() TO service_role;

DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(g.kind || ' ' || g.name || ': ' || g.problem, E'\n') INTO v FROM public.meter_visibility_guard() g;
  IF v IS NOT NULL THEN RAISE EXCEPTION E'meter visibility guard:\n%', v; END IF;
END $$;
