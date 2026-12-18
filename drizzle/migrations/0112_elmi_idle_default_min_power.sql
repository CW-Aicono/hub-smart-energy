-- v1.62.0: ELMI – Grundeinstellung fest „Ruhe“, einstellbare Mindestleistung, Reaktion der Station im Regelverlauf.
-- Wiederholbar: ADD COLUMN IF NOT EXISTS, CREATE OR REPLACE, Umwandlung nur für Zeilen mit anderer Grundeinstellung.

ALTER TABLE public.energy_storages
  ADD COLUMN IF NOT EXISTS min_setpoint_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS min_setpoint_confirmed_by uuid,
  ADD COLUMN IF NOT EXISTS min_setpoint_guard_since timestamptz;
COMMENT ON COLUMN public.energy_storages.min_setpoint_confirmed_at IS 'Mindestleistung unter 5 kW: bestätigt, dass in der ELMI derselbe Wert eingestellt ist.';
COMMENT ON COLUMN public.energy_storages.min_setpoint_guard_since IS 'Schutz bei wiederholter Abweichung beim Entladen: der Regler nutzt 5 kW Mindestleistung, bis sie neu bestätigt wird.';

ALTER TABLE public.storage_control_log
  ADD COLUMN IF NOT EXISTS response_kw numeric,
  ADD COLUMN IF NOT EXISTS response_at timestamptz,
  ADD COLUMN IF NOT EXISTS response_state text,
  ADD COLUMN IF NOT EXISTS min_guard boolean;
COMMENT ON COLUMN public.storage_control_log.response_state IS 'Reaktion der Station laut 1070/1072 in der nächsten Lieferung: ok | no_response | deviating.';
COMMENT ON COLUMN public.storage_control_log.ack_state IS 'Rückmeldung Sollwert (1078): confirmed | deviating | superseded (ersetzt vor Rückmeldung).';

-- Andere Grundeinstellung als „Ruhe“ → Zeitfenster: je Wochentag nur die nicht belegten Zeiten füllen,
-- bestehende Fenster bleiben unverändert. NULL = es würden zu viele Fenster. Gleiche Regel wie fillDefaultMode (storageEms.ts).
CREATE OR REPLACE FUNCTION public.ems_schedule_fill_default(p_schedule jsonb, p_max_windows integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $fill$
DECLARE
  v_mode text := p_schedule->>'default_mode';
  v_windows jsonb := CASE WHEN jsonb_typeof(p_schedule->'windows') = 'array' THEN p_schedule->'windows' ELSE '[]'::jsonb END;
  v_added jsonb;
BEGIN
  IF p_schedule IS NULL OR v_mode IS NULL OR v_mode = 'idle' THEN RETURN p_schedule; END IF;
  WITH w AS (
    SELECT split_part(x->>'start', ':', 1)::int * 60 + left(split_part(x->>'start', ':', 2), 2)::int AS s,
           split_part(x->>'end', ':', 1)::int * 60 + left(split_part(x->>'end', ':', 2), 2)::int AS e,
           CASE WHEN jsonb_typeof(x->'days') = 'array' AND jsonb_array_length(x->'days') > 0
                THEN ARRAY(SELECT DISTINCT d::int FROM jsonb_array_elements_text(x->'days') d WHERE d ~ '^[1-7]$')
                ELSE ARRAY[1,2,3,4,5,6,7] END AS days
    FROM jsonb_array_elements(v_windows) x
    WHERE left(x->>'start', 5) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND left(x->>'end', 5) ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
      AND left(x->>'start', 5) <> left(x->>'end', 5)
  ), seg AS (
    SELECT d AS day, w.s AS f, w.e AS t FROM w, unnest(w.days) d WHERE w.s < w.e
    UNION ALL SELECT d, w.s, 1440 FROM w, unnest(w.days) d WHERE w.s > w.e
    -- Fenster über Mitternacht zählen zum Starttag; der zweite Teil belegt den Folgetag.
    UNION ALL SELECT CASE WHEN d = 7 THEN 1 ELSE d + 1 END, 0, w.e FROM w, unnest(w.days) d WHERE w.s > w.e AND w.e > 0
  ), free_min AS (
    SELECT dd.day, mm.m FROM generate_series(1, 7) dd(day) CROSS JOIN generate_series(0, 1439) mm(m)
    WHERE NOT EXISTS (SELECT 1 FROM seg WHERE seg.day = dd.day AND mm.m >= seg.f AND mm.m < seg.t)
  ), isl AS (
    SELECT day, m, m - row_number() OVER (PARTITION BY day ORDER BY m) AS g FROM free_min
  ), rng AS (
    SELECT day, min(m)::int AS f, (max(m) + 1)::int AS t FROM isl GROUP BY day, g
  ), parts AS (
    -- Ein ganz freier Tag wird geteilt, weil Start = Ende kein gültiges Fenster ist.
    SELECT day, f, t FROM rng WHERE NOT (f = 0 AND t = 1440)
    UNION ALL SELECT day, 0, 720 FROM rng WHERE f = 0 AND t = 1440
    UNION ALL SELECT day, 720, 1440 FROM rng WHERE f = 0 AND t = 1440
  ), grp AS (
    SELECT f, t, array_agg(day ORDER BY day) AS days FROM parts GROUP BY f, t
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'start', lpad((f / 60)::text, 2, '0') || ':' || lpad((f % 60)::text, 2, '0'),
      'end', lpad(((t % 1440) / 60)::text, 2, '0') || ':' || lpad((t % 60)::text, 2, '0'),
      'days', CASE WHEN cardinality(days) = 7 THEN '[]'::jsonb ELSE to_jsonb(days) END,
      'mode', v_mode, 'power_mode', 'fixed', 'power_kw', NULL, 'target_soc_pct', 100) ORDER BY f, t), '[]'::jsonb)
    INTO v_added FROM grp;
  IF jsonb_array_length(v_windows) + jsonb_array_length(v_added) > p_max_windows THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('default_mode', 'idle', 'windows', v_windows || v_added);
END;
$fill$;
REVOKE ALL ON FUNCTION public.ems_schedule_fill_default(jsonb, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ems_schedule_fill_default(jsonb, integer) TO service_role;

-- ELMI mit Speicher: außerhalb der Zeitfenster gilt künftig „Ruhe“. Zu viele Fenster → Zeile bleibt, die Oberfläche weist darauf hin.
UPDATE public.energy_storages s
SET ems_schedule = public.ems_schedule_fill_default(s.ems_schedule)
WHERE s.device_template = 'elmi_aio' AND s.has_battery IS NOT FALSE
  AND s.ems_schedule IS NOT NULL AND COALESCE(s.ems_schedule->>'default_mode', 'idle') <> 'idle'
  AND public.ems_schedule_fill_default(s.ems_schedule) IS NOT NULL;

CREATE OR REPLACE FUNCTION public.save_station_energy_setup(p_charge_point_id uuid, p_tenant_id uuid, p_actor jsonb, p_charge_point jsonb, p_storage jsonb, p_house_fuse_a numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  cp public.charge_points%ROWTYPE;
  st public.energy_storages%ROWTYPE;
  v_fuse numeric;
  v_before jsonb;
  v_after jsonb;
  v_created boolean := false;
  v_min numeric;
  v_confirm boolean;
BEGIN
  SELECT * INTO cp FROM public.charge_points WHERE id = p_charge_point_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'charge_point_not_found'; END IF;

  SELECT grid_fuse_a INTO v_fuse FROM public.locations WHERE id = cp.location_id AND tenant_id = p_tenant_id;
  SELECT * INTO st FROM public.energy_storages
    WHERE charge_point_id = cp.id AND tenant_id = p_tenant_id ORDER BY created_at LIMIT 1 FOR UPDATE;

  -- Mindestleistung der Station: ab 2 kW; unter 5 kW nur mit Bestätigung, dass die ELMI denselben Wert hat.
  v_min := NULLIF(p_storage->>'min_setpoint_kw', '')::numeric;
  v_confirm := COALESCE((p_storage->>'min_setpoint_confirm')::boolean, false);
  IF v_min IS NOT NULL THEN
    IF v_min < 2 OR v_min > 1000 THEN RAISE EXCEPTION 'min_power_invalid'; END IF;
    IF v_min < 5 AND NOT v_confirm AND (st.id IS NULL OR st.min_setpoint_kw IS DISTINCT FROM v_min
        OR st.min_setpoint_confirmed_at IS NULL OR st.min_setpoint_guard_since IS NOT NULL) THEN
      RAISE EXCEPTION 'min_power_confirm_required';
    END IF;
  END IF;

  v_before := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw,
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at);

  UPDATE public.charge_points SET
    data_source = p_charge_point->>'data_source',
    loxone_integration_id = NULLIF(p_charge_point->>'loxone_integration_id', '')::uuid,
    loxone_bindings = COALESCE(p_charge_point->'loxone_bindings', '{}'::jsonb)
  WHERE id = cp.id
  RETURNING * INTO cp;

  -- Nur bei Modbus: Steuerungs-Eintrag der Station (mit oder ohne Akku) und Hausanschluss-Sicherung.
  IF p_storage IS NOT NULL THEN
    IF st.id IS NULL THEN
      INSERT INTO public.energy_storages (tenant_id, location_id, charge_point_id, name, device_template, setpoint_send_factor, heartbeat_mode)
      VALUES (p_tenant_id, cp.location_id, cp.id, left(COALESCE(NULLIF(p_storage->>'name', ''), cp.name), 120), 'elmi_aio', 10000, 'counter')
      RETURNING * INTO st;
      v_created := true;
    END IF;

    UPDATE public.energy_storages SET
      location_id = COALESCE(location_id, cp.location_id),
      setpoint_integration_id = NULLIF(p_storage->>'setpoint_integration_id', '')::uuid,
      setpoint_control_uuid = NULLIF(btrim(p_storage->>'setpoint_control_uuid'), ''),
      heartbeat_control_uuid = NULLIF(btrim(p_storage->>'heartbeat_control_uuid'), ''),
      heartbeat_mode = p_storage->>'heartbeat_mode',
      setpoint_send_factor = CASE WHEN device_template = 'elmi_aio' THEN 10000 ELSE setpoint_send_factor END,
      cp_power_unit = CASE WHEN device_template = 'elmi_aio' THEN 'kW' ELSE cp_power_unit END,
      zero_ref_meter_id = NULLIF(p_storage->>'zero_ref_meter_id', '')::uuid,
      zero_buffer_kw = (p_storage->>'zero_buffer_kw')::numeric,
      min_soc_pct = (p_storage->>'min_soc_pct')::numeric,
      has_battery = (p_storage->>'has_battery')::boolean,
      station_limit_a = NULLIF(p_storage->>'station_limit_a', '')::numeric,
      ems_margin_kw = (p_storage->>'ems_margin_kw')::numeric,
      -- Der Wochenplan ist die einzige Quelle des Reglers; die alten Felder bleiben unverändert stehen.
      ems_schedule = p_storage->'ems_schedule',
      ems_pv_min_kw = COALESCE((p_storage->>'ems_pv_min_kw')::numeric, ems_pv_min_kw),
      ems_pv_buffer_kw = COALESCE((p_storage->>'ems_pv_buffer_kw')::numeric, ems_pv_buffer_kw),
      ems_priority = p_storage->>'ems_priority',
      min_setpoint_kw = COALESCE(v_min, min_setpoint_kw),
      min_setpoint_confirmed_at = CASE WHEN v_min IS NULL THEN min_setpoint_confirmed_at WHEN v_min >= 5 THEN NULL WHEN v_confirm THEN now() ELSE min_setpoint_confirmed_at END,
      min_setpoint_confirmed_by = CASE WHEN v_min IS NULL THEN min_setpoint_confirmed_by WHEN v_min >= 5 THEN NULL WHEN v_confirm THEN NULLIF(p_actor->>'user_id', '')::uuid ELSE min_setpoint_confirmed_by END,
      -- Der Schutz bei wiederholter Abweichung endet nur mit einer neuen Bestätigung (oder ab 5 kW).
      min_setpoint_guard_since = CASE WHEN v_min IS NULL THEN min_setpoint_guard_since WHEN v_min >= 5 OR v_confirm THEN NULL ELSE min_setpoint_guard_since END,
      register_bindings = COALESCE(p_storage->'register_bindings', '{}'::jsonb)
    WHERE id = st.id
    RETURNING * INTO st;

    IF cp.location_id IS NOT NULL THEN
      UPDATE public.locations SET grid_fuse_a = p_house_fuse_a WHERE id = cp.location_id AND tenant_id = p_tenant_id
      RETURNING grid_fuse_a INTO v_fuse;
    END IF;
  END IF;

  v_after := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw,
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at);

  -- Sicherheitsrelevante Werte: jede Änderung mit Alt/Neu ins Audit-Protokoll.
  IF v_before IS DISTINCT FROM v_after THEN
    INSERT INTO public.audit_logs (actor_user_id, actor_email, actor_role, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
    VALUES (
      NULLIF(p_actor->>'user_id', '')::uuid, p_actor->>'email', p_actor->>'role', p_tenant_id,
      'station_energy_setup.update', 'charge_point', cp.id, cp.name, v_before, v_after,
      jsonb_build_object('storage_id', st.id, 'storage_created', v_created));
  END IF;

  RETURN jsonb_build_object('storage_id', st.id, 'created', v_created);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_station_energy_setup(uuid, uuid, jsonb, jsonb, jsonb, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_station_energy_setup(uuid, uuid, jsonb, jsonb, jsonb, numeric) TO service_role;