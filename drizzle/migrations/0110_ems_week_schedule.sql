-- v1.61.0: Ein gemeinsamer Wochenplan für Netzladen, Nullregelung und PV-Überschuss (wiederholbar).
ALTER TABLE public.energy_storages
  ADD COLUMN IF NOT EXISTS ems_schedule jsonb,
  ADD COLUMN IF NOT EXISTS ems_pv_min_kw numeric NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS ems_pv_buffer_kw numeric,
  ADD COLUMN IF NOT EXISTS ems_pv_low_since timestamptz;

-- Der PV-Puffer übernimmt den bisherigen gemeinsamen Puffer der Nullregelung.
UPDATE public.energy_storages SET ems_pv_buffer_kw = COALESCE(zero_buffer_kw, 0.5) WHERE ems_pv_buffer_kw IS NULL;
ALTER TABLE public.energy_storages ALTER COLUMN ems_pv_buffer_kw SET DEFAULT 0.5;
ALTER TABLE public.energy_storages ALTER COLUMN ems_pv_buffer_kw SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_ems_pv_check') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_ems_pv_check
      CHECK (ems_pv_min_kw >= 5 AND ems_pv_min_kw <= 1000 AND ems_pv_buffer_kw >= 0 AND ems_pv_buffer_kw <= 1000);
  END IF;
END $$;

-- Ladeplan und PV-Überschuss schließen sich nicht mehr aus.
ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_ems_plan_pv_exclusive;

ALTER TABLE public.storage_control_log
  ADD COLUMN IF NOT EXISTS station_source text,
  ADD COLUMN IF NOT EXISTS pv_surplus_kw numeric,
  ADD COLUMN IF NOT EXISTS pv_min_kw numeric;

-- Übernahme der Einstellungen bis v1.60.0 in den Wochenplan – dieselbe Regel wie scheduleFromLegacy (storageEms.ts).
-- Rangfolge des alten Reglers: Nullregelung vor Ladeplan vor PV; das Nullregelungs-Fenster steht deshalb zuerst.
CREATE OR REPLACE FUNCTION public.ems_schedule_from_legacy(
  p_has_battery boolean, p_zero_enabled boolean, p_zero_mode text, p_zero_start time, p_zero_end time, p_plan jsonb, p_pv boolean
) RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_windows jsonb := '[]'::jsonb;
  v_zero boolean := COALESCE(p_zero_enabled, true);
  v_pv boolean := COALESCE(p_pv, false);
  v_start text := to_char(COALESCE(p_zero_start, '22:00'::time), 'HH24:MI');
  v_end text := to_char(COALESCE(p_zero_end, '08:00'::time), 'HH24:MI');
  w jsonb;
BEGIN
  IF COALESCE(p_has_battery, true) = false THEN
    RETURN jsonb_build_object('default_mode', CASE WHEN v_pv THEN 'pv_surplus' ELSE 'grid_max' END, 'windows', '[]'::jsonb);
  END IF;
  IF v_zero AND (COALESCE(p_zero_mode, 'always') <> 'window' OR v_start = v_end) THEN
    RETURN jsonb_build_object('default_mode', 'zero_grid', 'windows', '[]'::jsonb);
  END IF;
  IF v_zero THEN
    v_windows := v_windows || jsonb_build_object(
      'start', v_start, 'end', v_end, 'days', '[]'::jsonb, 'mode', 'zero_grid',
      'power_mode', 'fixed', 'power_kw', NULL, 'target_soc_pct', 100);
  END IF;
  IF COALESCE((p_plan->>'enabled')::boolean, false) AND jsonb_typeof(p_plan->'windows') = 'array' THEN
    FOR w IN SELECT * FROM jsonb_array_elements(p_plan->'windows') LOOP
      v_windows := v_windows || jsonb_build_object(
        'start', left(COALESCE(w->>'start', ''), 5), 'end', left(COALESCE(w->>'end', ''), 5),
        'days', CASE WHEN jsonb_typeof(w->'days') = 'array' THEN w->'days' ELSE '[]'::jsonb END,
        'mode', 'grid_charge',
        'power_mode', CASE WHEN p_plan->>'power_mode' = 'max' THEN 'max' ELSE 'fixed' END,
        'power_kw', CASE WHEN jsonb_typeof(p_plan->'power_kw') = 'number' THEN p_plan->'power_kw' ELSE 'null'::jsonb END,
        'target_soc_pct', CASE WHEN jsonb_typeof(p_plan->'target_soc_pct') = 'number' THEN p_plan->'target_soc_pct' ELSE '100'::jsonb END);
    END LOOP;
  END IF;
  RETURN jsonb_build_object('default_mode', CASE WHEN v_pv THEN 'pv_surplus' ELSE 'idle' END, 'windows', v_windows);
END;
$$;
REVOKE ALL ON FUNCTION public.ems_schedule_from_legacy(boolean, boolean, text, time, time, jsonb, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ems_schedule_from_legacy(boolean, boolean, text, time, time, jsonb, boolean) TO service_role;

-- Übernahme nur dort, wo noch kein Wochenplan gespeichert ist.
UPDATE public.energy_storages SET ems_schedule = public.ems_schedule_from_legacy(
  has_battery, zero_grid_enabled, zero_schedule_mode, zero_window_start, zero_window_end, ems_charge_plan, ems_pv_surplus)
WHERE ems_schedule IS NULL;

-- Die ältere Speicherkarte (Stationen ohne die neue Einrichtungsseite) schreibt weiter die alten Felder:
-- ändert sich dort etwas, ohne dass ein Wochenplan mitgeschickt wird, wird er neu daraus abgeleitet.
CREATE OR REPLACE FUNCTION public.energy_storages_sync_ems_schedule() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.ems_schedule IS NULL THEN
      NEW.ems_schedule := public.ems_schedule_from_legacy(
        NEW.has_battery, NEW.zero_grid_enabled, NEW.zero_schedule_mode, NEW.zero_window_start, NEW.zero_window_end, NEW.ems_charge_plan, NEW.ems_pv_surplus);
    END IF;
  ELSIF NEW.ems_schedule IS NULL OR (
    NEW.ems_schedule IS NOT DISTINCT FROM OLD.ems_schedule AND (
      NEW.zero_grid_enabled IS DISTINCT FROM OLD.zero_grid_enabled OR NEW.zero_schedule_mode IS DISTINCT FROM OLD.zero_schedule_mode
      OR NEW.zero_window_start IS DISTINCT FROM OLD.zero_window_start OR NEW.zero_window_end IS DISTINCT FROM OLD.zero_window_end
      OR NEW.ems_charge_plan IS DISTINCT FROM OLD.ems_charge_plan OR NEW.ems_pv_surplus IS DISTINCT FROM OLD.ems_pv_surplus)
  ) THEN
    NEW.ems_schedule := public.ems_schedule_from_legacy(
      NEW.has_battery, NEW.zero_grid_enabled, NEW.zero_schedule_mode, NEW.zero_window_start, NEW.zero_window_end, NEW.ems_charge_plan, NEW.ems_pv_surplus);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.energy_storages_sync_ems_schedule() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS energy_storages_sync_ems_schedule ON public.energy_storages;
CREATE TRIGGER energy_storages_sync_ems_schedule
  BEFORE INSERT OR UPDATE ON public.energy_storages
  FOR EACH ROW EXECUTE FUNCTION public.energy_storages_sync_ems_schedule();

COMMENT ON COLUMN public.energy_storages.ems_schedule IS 'Wochenplan des Energiemanagements: default_mode und windows[{start,end,days,mode,power_mode,power_kw,target_soc_pct}]. Einzige Quelle des Reglers für die Betriebsart.';
COMMENT ON COLUMN public.energy_storages.ems_pv_min_kw IS 'PV-Überschussladen: Mindest-Überschuss für den Start in kW (mindestens 5).';
COMMENT ON COLUMN public.energy_storages.ems_pv_buffer_kw IS 'PV-Überschussladen: eigener Sicherheitspuffer in kW.';
COMMENT ON COLUMN public.energy_storages.ems_pv_low_since IS 'PV-Überschussladen: seit wann der Überschuss unter der Mindestleistung liegt (Duldungszeit).';
COMMENT ON COLUMN public.energy_storages.zero_grid_enabled IS 'DEPRECATED: replaced by ems_schedule. Wird nur noch von der älteren Speicherkarte geschrieben und dann in den Wochenplan übernommen.';
COMMENT ON COLUMN public.energy_storages.zero_schedule_mode IS 'DEPRECATED: replaced by ems_schedule.';
COMMENT ON COLUMN public.energy_storages.zero_window_start IS 'DEPRECATED: replaced by ems_schedule.';
COMMENT ON COLUMN public.energy_storages.zero_window_end IS 'DEPRECATED: replaced by ems_schedule.';
COMMENT ON COLUMN public.energy_storages.ems_charge_plan IS 'DEPRECATED: replaced by ems_schedule.';
COMMENT ON COLUMN public.energy_storages.ems_pv_surplus IS 'DEPRECATED: replaced by ems_schedule.';

CREATE OR REPLACE FUNCTION public.save_station_energy_setup(
  p_charge_point_id uuid,
  p_tenant_id uuid,
  p_actor jsonb,
  p_charge_point jsonb,
  p_storage jsonb,
  p_house_fuse_a numeric
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cp public.charge_points%ROWTYPE;
  st public.energy_storages%ROWTYPE;
  v_fuse numeric;
  v_before jsonb;
  v_after jsonb;
  v_created boolean := false;
BEGIN
  SELECT * INTO cp FROM public.charge_points WHERE id = p_charge_point_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'charge_point_not_found'; END IF;

  SELECT grid_fuse_a INTO v_fuse FROM public.locations WHERE id = cp.location_id AND tenant_id = p_tenant_id;
  SELECT * INTO st FROM public.energy_storages
    WHERE charge_point_id = cp.id AND tenant_id = p_tenant_id ORDER BY created_at LIMIT 1 FOR UPDATE;

  v_before := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw);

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
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw);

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
$$;

REVOKE ALL ON FUNCTION public.save_station_energy_setup(uuid, uuid, jsonb, jsonb, jsonb, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_station_energy_setup(uuid, uuid, jsonb, jsonb, jsonb, numeric) TO service_role;