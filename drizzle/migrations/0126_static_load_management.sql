-- v1.68.0 (Teil D): Statisches Lastmanagement ohne Messgerät am Hausanschluss.
-- Wiederholbar: Spalten mit IF NOT EXISTS, Regeln und Trigger werden neu angelegt, Funktionen ersetzt.

ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS load_management_mode text NOT NULL DEFAULT 'dynamic';
ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_load_management_mode_check;
ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_load_management_mode_check CHECK (load_management_mode IN ('dynamic', 'static'));
COMMENT ON COLUMN public.energy_storages.load_management_mode IS 'dynamic = Grenze aus Absicherung, Reserve und Zähler am Hausanschluss; static = fester Höchstwert Absicherung − Reserve, nur Werte der Station';

ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS load_mode text;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS static_status text;

-- >>> static-load-functions
-- Gilt auf jedem Schreibweg: im statischen Betrieb gibt es keine Betriebsart, die einen Messwert am Hausanschluss braucht, und kein PV-Konto.
CREATE OR REPLACE FUNCTION public.enforce_storage_static_load_mode()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.load_management_mode IS DISTINCT FROM 'static' THEN RETURN NEW; END IF;
  IF COALESCE(NEW.pv_credit_enabled, false) THEN RAISE EXCEPTION 'static_mode_needs_meter'; END IF;
  IF COALESCE(NEW.ems_schedule->>'default_mode', '') IN ('zero_grid', 'pv_zero_grid', 'pv_surplus') OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(NEW.ems_schedule->'windows') = 'array' THEN NEW.ems_schedule->'windows' ELSE '[]'::jsonb END) w
      WHERE w->>'mode' IN ('zero_grid', 'pv_zero_grid', 'pv_surplus')) THEN
    RAISE EXCEPTION 'static_mode_needs_meter';
  END IF;
  RETURN NEW;
END $fn$;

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
  v_pv boolean;
  v_validity integer;
  v_capacity numeric;
  v_eff numeric;
  v_load text;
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
    IF v_mode = 'phase' AND COALESCE(p_storage->>'load_management_mode', st.load_management_mode, 'dynamic') <> 'static' AND (COALESCE(v_phase->>'p_l1', '') = '' OR COALESCE(v_phase->>'p_l2', '') = '' OR COALESCE(v_phase->>'p_l3', '') = '') THEN
      RAISE EXCEPTION 'phase_power_required';
    END IF;
  END IF;

  -- PV-Konto, Akkukapazität und Wirkungsgrad (Hin und Rück). Fehlt die Angabe, bleiben die gespeicherten Werte.
  IF p_storage ? 'pv_credit_enabled' THEN
    v_pv := COALESCE((p_storage->>'pv_credit_enabled')::boolean, false);
    v_validity := NULLIF(p_storage->>'pv_credit_validity_hours', '')::integer;
    v_capacity := COALESCE(NULLIF(p_storage->>'capacity_kwh', '')::numeric, 0);
    v_eff := NULLIF(p_storage->>'efficiency_pct', '')::numeric;
    IF v_validity IS NOT NULL AND (v_validity < 1 OR v_validity > 168) THEN RAISE EXCEPTION 'pv_validity_invalid'; END IF;
    IF v_capacity < 0 OR v_capacity > 100000 THEN RAISE EXCEPTION 'capacity_invalid'; END IF;
    IF v_eff IS NULL OR v_eff < 50 OR v_eff > 100 THEN RAISE EXCEPTION 'pv_efficiency_invalid'; END IF;
  END IF;
  -- „Nullregelung nur mit PV-Strom“ nur mit eingeschaltetem PV-Konto.
  IF p_storage IS NOT NULL AND COALESCE(v_pv, st.pv_credit_enabled, false) = false AND EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_storage->'ems_schedule'->'windows') = 'array' THEN p_storage->'ems_schedule'->'windows' ELSE '[]'::jsonb END) w
      WHERE w->>'mode' = 'pv_zero_grid') THEN
    RAISE EXCEPTION 'pv_credit_required';
  END IF;

  -- Lastmanagement: dynamisch (Zähler am Hausanschluss) oder statisch (fester Höchstwert). Fehlt die Angabe, bleibt der gespeicherte Wert.
  v_load := p_storage->>'load_management_mode';
  IF v_load IS NOT NULL AND v_load NOT IN ('dynamic', 'static') THEN RAISE EXCEPTION 'load_mode_invalid'; END IF;

  v_before := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw,
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at,
    'house_measure_mode', st.house_measure_mode, 'house_phase_bindings', st.house_phase_bindings)
    || jsonb_build_object('pv_credit_enabled', st.pv_credit_enabled, 'pv_credit_validity_hours', st.pv_credit_validity_hours,
      'pv_credit_deduct_vehicle', st.pv_credit_deduct_vehicle, 'capacity_kwh', st.capacity_kwh, 'efficiency_pct', st.efficiency_pct,
      'load_management_mode', st.load_management_mode);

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
      load_management_mode = COALESCE(v_load, load_management_mode),
      house_measure_mode = COALESCE(v_mode, house_measure_mode),
      house_phase_bindings = CASE WHEN v_mode IS NULL THEN house_phase_bindings ELSE v_phase END,
      pv_credit_enabled = COALESCE(v_pv, pv_credit_enabled),
      pv_credit_validity_hours = CASE WHEN v_pv IS NULL THEN pv_credit_validity_hours ELSE v_validity END,
      pv_credit_deduct_vehicle = CASE WHEN v_pv IS NULL THEN pv_credit_deduct_vehicle ELSE COALESCE((p_storage->>'pv_credit_deduct_vehicle')::boolean, false) END,
      -- Neu eingeschaltet: die erste Buchung setzt nur den Zeitpunkt, es wird nichts nachgebucht.
      pv_credit_last_booked_at = CASE WHEN v_pv IS TRUE AND pv_credit_enabled IS NOT TRUE THEN NULL ELSE pv_credit_last_booked_at END,
      capacity_kwh = CASE WHEN v_pv IS NULL THEN capacity_kwh ELSE v_capacity END,
      efficiency_pct = CASE WHEN v_pv IS NULL THEN efficiency_pct ELSE v_eff END,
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
    'house_measure_mode', st.house_measure_mode, 'house_phase_bindings', st.house_phase_bindings)
    || jsonb_build_object('pv_credit_enabled', st.pv_credit_enabled, 'pv_credit_validity_hours', st.pv_credit_validity_hours,
      'pv_credit_deduct_vehicle', st.pv_credit_deduct_vehicle, 'capacity_kwh', st.capacity_kwh, 'efficiency_pct', st.efficiency_pct,
      'load_management_mode', st.load_management_mode);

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
-- <<< static-load-functions

-- Name mit „zz“: läuft nach den Triggern, die den Wochenplan aus alten Feldern bilden.
DROP TRIGGER IF EXISTS trg_zz_enforce_storage_static_load_mode ON public.energy_storages;
CREATE TRIGGER trg_zz_enforce_storage_static_load_mode BEFORE INSERT OR UPDATE ON public.energy_storages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_storage_static_load_mode();