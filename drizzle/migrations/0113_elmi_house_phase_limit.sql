-- v1.63.0: Hausanschluss-Grenze je Phase (L1/L2/L3). Wiederholbar; bestehende Stationen bleiben auf 'total'.
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS house_measure_mode text NOT NULL DEFAULT 'total';
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS house_phase_bindings jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_house_measure_mode_check') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_house_measure_mode_check CHECK (house_measure_mode IN ('total', 'phase'));
  END IF;
END $$;
COMMENT ON COLUMN public.energy_storages.house_measure_mode IS 'Messung am Hausanschluss: total = Gesamtleistung, phase = Einzelphasen L1/L2/L3';
COMMENT ON COLUMN public.energy_storages.house_phase_bindings IS 'Miniserver-Werte je Phase: p_l1..3 Wirkleistung (Pflicht), i_l1..3 Strom, u_l1..3 Spannung';

ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS phase_status text;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS phase_values jsonb;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS station_current_dev_a numeric;
COMMENT ON COLUMN public.storage_control_log.phase_status IS 'ok = Phasenrechnung verwendet, missing/mismatch = Rückfall auf die Gesamtleistung';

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
  v_mode text;
  v_phase jsonb;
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

  -- Messung am Hausanschluss: Einzelphasen nur mit Wirkleistung L1–L3. Fehlt die Angabe, bleibt die gespeicherte Messart.
  v_mode := p_storage->>'house_measure_mode';
  v_phase := COALESCE(p_storage->'house_phase_bindings', '{}'::jsonb);
  IF v_mode IS NOT NULL THEN
    IF v_mode NOT IN ('total', 'phase') THEN RAISE EXCEPTION 'house_measure_mode_invalid'; END IF;
    IF v_mode = 'phase' AND (COALESCE(v_phase->>'p_l1', '') = '' OR COALESCE(v_phase->>'p_l2', '') = '' OR COALESCE(v_phase->>'p_l3', '') = '') THEN
      RAISE EXCEPTION 'phase_power_required';
    END IF;
  END IF;

  v_before := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw,
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at,
    'house_measure_mode', st.house_measure_mode, 'house_phase_bindings', st.house_phase_bindings);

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
      house_measure_mode = COALESCE(v_mode, house_measure_mode),
      house_phase_bindings = CASE WHEN v_mode IS NULL THEN house_phase_bindings ELSE v_phase END,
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
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at,
    'house_measure_mode', st.house_measure_mode, 'house_phase_bindings', st.house_phase_bindings);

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