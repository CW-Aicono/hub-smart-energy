-- v1.64.0: PV-Konto und „Nullregelung nur mit PV-Strom“ (ELMI). Wiederholbar; bestehende Stationen bleiben unverändert (Konto aus).
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS pv_credit_enabled boolean NOT NULL DEFAULT false;
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS pv_credit_validity_hours integer;
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS pv_credit_deduct_vehicle boolean NOT NULL DEFAULT false;
ALTER TABLE public.energy_storages ADD COLUMN IF NOT EXISTS pv_credit_last_booked_at timestamptz;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_pv_credit_validity_check') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_pv_credit_validity_check CHECK (pv_credit_validity_hours IS NULL OR pv_credit_validity_hours BETWEEN 1 AND 168);
  END IF;
END $$;
COMMENT ON COLUMN public.energy_storages.pv_credit_enabled IS 'PV-Konto: in den Akku geladener PV-Strom wird als Guthaben in kWh mitgezählt';
COMMENT ON COLUMN public.energy_storages.pv_credit_validity_hours IS 'Gültigkeit jeder Einzahlung in Stunden; NULL = bis verbraucht';
COMMENT ON COLUMN public.energy_storages.pv_credit_deduct_vehicle IS 'Fahrzeugladung aus dem Akku wird vom PV-Konto abgezogen';
COMMENT ON COLUMN public.energy_storages.efficiency_pct IS 'Wirkungsgrad Hin und Rück zusammen in Prozent';

ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS pv_credit_kwh numeric;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS pv_credit_delta_kwh numeric;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS pv_credit_note text;

-- Einzahlungen je Stunde (älteste zuerst verbraucht); vollständig verbrauchte Zeilen werden entfernt.
CREATE TABLE IF NOT EXISTS public.storage_pv_credit_lots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  storage_id uuid NOT NULL REFERENCES public.energy_storages(id) ON DELETE CASCADE,
  hour_start timestamptz NOT NULL,
  credited_kwh numeric NOT NULL DEFAULT 0,
  used_kwh numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storage_id, hour_start)
);
CREATE INDEX IF NOT EXISTS storage_pv_credit_lots_tenant_idx ON public.storage_pv_credit_lots (tenant_id);
GRANT SELECT ON public.storage_pv_credit_lots TO authenticated;
GRANT ALL ON public.storage_pv_credit_lots TO service_role;
ALTER TABLE public.storage_pv_credit_lots ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant users can read pv credit lots" ON public.storage_pv_credit_lots;
CREATE POLICY "Tenant users can read pv credit lots" ON public.storage_pv_credit_lots FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.get_user_tenant_id()) OR public.partner_has_tenant_access((SELECT auth.uid()), tenant_id) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
DROP POLICY IF EXISTS "Service role manages pv credit lots" ON public.storage_pv_credit_lots;
CREATE POLICY "Service role manages pv credit lots" ON public.storage_pv_credit_lots FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Stundenwerte für das Diagramm; dauerhaft, weil der Regelverlauf bereinigt wird.
-- Je Stunde gilt: eingezahlt − entnommen − abgelaufen − gestrichen − zurückgesetzt = Änderung des Guthabens.
CREATE TABLE IF NOT EXISTS public.storage_pv_credit_hourly (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  storage_id uuid NOT NULL REFERENCES public.energy_storages(id) ON DELETE CASCADE,
  hour_start timestamptz NOT NULL,
  credited_kwh numeric NOT NULL DEFAULT 0,
  withdrawn_kwh numeric NOT NULL DEFAULT 0,
  expired_kwh numeric NOT NULL DEFAULT 0,
  capped_kwh numeric NOT NULL DEFAULT 0,
  reset_kwh numeric NOT NULL DEFAULT 0,
  balance_kwh numeric NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (storage_id, hour_start)
);
CREATE INDEX IF NOT EXISTS storage_pv_credit_hourly_tenant_idx ON public.storage_pv_credit_hourly (tenant_id);
GRANT SELECT ON public.storage_pv_credit_hourly TO authenticated;
GRANT ALL ON public.storage_pv_credit_hourly TO service_role;
ALTER TABLE public.storage_pv_credit_hourly ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Tenant users can read pv credit hourly" ON public.storage_pv_credit_hourly;
CREATE POLICY "Tenant users can read pv credit hourly" ON public.storage_pv_credit_hourly FOR SELECT TO authenticated
  USING (tenant_id = (SELECT public.get_user_tenant_id()) OR public.partner_has_tenant_access((SELECT auth.uid()), tenant_id) OR (SELECT public.has_role((SELECT auth.uid()), 'super_admin'::public.app_role)));
DROP POLICY IF EXISTS "Service role manages pv credit hourly" ON public.storage_pv_credit_hourly;
CREATE POLICY "Service role manages pv credit hourly" ON public.storage_pv_credit_hourly FOR ALL TO service_role USING (true) WITH CHECK (true);

-- >>> pv-credit-functions
-- Eine Buchung je Zeitraum: Zeilensperre auf der Station; gebucht wird nur, wenn der erwartete letzte Buchungszeitpunkt noch gilt.
CREATE OR REPLACE FUNCTION public.book_storage_pv_credit(p_storage_id uuid, p_expected_last timestamptz, p_now timestamptz, p_credit_kwh numeric, p_debit_kwh numeric, p_cap_kwh numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  st record;
  lot record;
  v_hour timestamptz := date_trunc('hour', p_now);
  v_credit numeric := GREATEST(COALESCE(p_credit_kwh, 0), 0);
  v_rest numeric := GREATEST(COALESCE(p_debit_kwh, 0), 0);
  v_take numeric;
  v_withdrawn numeric := 0;
  v_expired numeric := 0;
  v_capped numeric := 0;
  v_balance numeric := 0;
BEGIN
  SELECT id, tenant_id, pv_credit_enabled, pv_credit_validity_hours, pv_credit_last_booked_at INTO st
    FROM public.energy_storages WHERE id = p_storage_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'storage_not_found'; END IF;

  SELECT COALESCE(sum(credited_kwh - used_kwh), 0) INTO v_balance FROM public.storage_pv_credit_lots WHERE storage_id = st.id;
  IF NOT st.pv_credit_enabled OR st.pv_credit_last_booked_at IS DISTINCT FROM p_expected_last THEN
    RETURN jsonb_build_object('booked', false, 'balance_kwh', v_balance, 'credited_kwh', 0, 'withdrawn_kwh', 0, 'expired_kwh', 0, 'capped_kwh', 0);
  END IF;

  -- Ablauf: jede Einzahlung verfällt einzeln, gerechnet ab dem Stundenbeginn.
  IF st.pv_credit_validity_hours IS NOT NULL THEN
    SELECT COALESCE(sum(credited_kwh - used_kwh), 0) INTO v_expired FROM public.storage_pv_credit_lots
      WHERE storage_id = st.id AND hour_start + make_interval(hours => st.pv_credit_validity_hours) <= p_now;
    UPDATE public.storage_pv_credit_lots SET used_kwh = credited_kwh
      WHERE storage_id = st.id AND hour_start + make_interval(hours => st.pv_credit_validity_hours) <= p_now;
  END IF;

  IF v_credit > 0 THEN
    INSERT INTO public.storage_pv_credit_lots (tenant_id, storage_id, hour_start, credited_kwh)
    VALUES (st.tenant_id, st.id, v_hour, v_credit)
    ON CONFLICT (storage_id, hour_start) DO UPDATE SET credited_kwh = public.storage_pv_credit_lots.credited_kwh + EXCLUDED.credited_kwh;
  END IF;

  -- Entnahme: die ältesten Einzahlungen zuerst.
  FOR lot IN SELECT id, credited_kwh - used_kwh AS free FROM public.storage_pv_credit_lots
      WHERE storage_id = st.id AND credited_kwh > used_kwh ORDER BY hour_start LOOP
    EXIT WHEN v_rest <= 0;
    v_take := LEAST(lot.free, v_rest);
    UPDATE public.storage_pv_credit_lots SET used_kwh = used_kwh + v_take WHERE id = lot.id;
    v_rest := v_rest - v_take;
    v_withdrawn := v_withdrawn + v_take;
  END LOOP;

  -- Obergrenze aus Ladestand und Kapazität: Überschuss streichen, älteste zuerst.
  SELECT COALESCE(sum(credited_kwh - used_kwh), 0) INTO v_balance FROM public.storage_pv_credit_lots WHERE storage_id = st.id;
  IF p_cap_kwh IS NOT NULL AND v_balance > GREATEST(p_cap_kwh, 0) THEN
    v_rest := v_balance - GREATEST(p_cap_kwh, 0);
    FOR lot IN SELECT id, credited_kwh - used_kwh AS free FROM public.storage_pv_credit_lots
        WHERE storage_id = st.id AND credited_kwh > used_kwh ORDER BY hour_start LOOP
      EXIT WHEN v_rest <= 0;
      v_take := LEAST(lot.free, v_rest);
      UPDATE public.storage_pv_credit_lots SET used_kwh = used_kwh + v_take WHERE id = lot.id;
      v_rest := v_rest - v_take;
      v_capped := v_capped + v_take;
    END LOOP;
  END IF;

  DELETE FROM public.storage_pv_credit_lots WHERE storage_id = st.id AND used_kwh >= credited_kwh;
  SELECT COALESCE(sum(credited_kwh - used_kwh), 0) INTO v_balance FROM public.storage_pv_credit_lots WHERE storage_id = st.id;
  UPDATE public.energy_storages SET pv_credit_last_booked_at = p_now WHERE id = st.id;

  INSERT INTO public.storage_pv_credit_hourly (tenant_id, storage_id, hour_start, credited_kwh, withdrawn_kwh, expired_kwh, capped_kwh, balance_kwh)
  VALUES (st.tenant_id, st.id, v_hour, v_credit, v_withdrawn, v_expired, v_capped, v_balance)
  ON CONFLICT (storage_id, hour_start) DO UPDATE SET
    credited_kwh = public.storage_pv_credit_hourly.credited_kwh + EXCLUDED.credited_kwh,
    withdrawn_kwh = public.storage_pv_credit_hourly.withdrawn_kwh + EXCLUDED.withdrawn_kwh,
    expired_kwh = public.storage_pv_credit_hourly.expired_kwh + EXCLUDED.expired_kwh,
    capped_kwh = public.storage_pv_credit_hourly.capped_kwh + EXCLUDED.capped_kwh,
    balance_kwh = EXCLUDED.balance_kwh,
    updated_at = now();

  RETURN jsonb_build_object('booked', true, 'balance_kwh', v_balance, 'credited_kwh', v_credit, 'withdrawn_kwh', v_withdrawn, 'expired_kwh', v_expired, 'capped_kwh', v_capped);
END;
$function$;

-- Guthaben auf 0 setzen: in derselben Transaktion in die Stundenwerte (reset_kwh) und ins Audit-Protokoll.
CREATE OR REPLACE FUNCTION public.reset_storage_pv_credit(p_storage_id uuid, p_tenant_id uuid, p_actor jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  st record;
  v_balance numeric := 0;
BEGIN
  SELECT id, tenant_id, name INTO st FROM public.energy_storages WHERE id = p_storage_id AND tenant_id = p_tenant_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'storage_not_found'; END IF;
  SELECT COALESCE(sum(credited_kwh - used_kwh), 0) INTO v_balance FROM public.storage_pv_credit_lots WHERE storage_id = st.id;
  DELETE FROM public.storage_pv_credit_lots WHERE storage_id = st.id;

  INSERT INTO public.storage_pv_credit_hourly (tenant_id, storage_id, hour_start, reset_kwh, balance_kwh)
  VALUES (st.tenant_id, st.id, date_trunc('hour', now()), v_balance, 0)
  ON CONFLICT (storage_id, hour_start) DO UPDATE SET
    reset_kwh = public.storage_pv_credit_hourly.reset_kwh + EXCLUDED.reset_kwh, balance_kwh = 0, updated_at = now();

  INSERT INTO public.audit_logs (actor_user_id, actor_email, actor_role, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (NULLIF(p_actor->>'user_id', '')::uuid, p_actor->>'email', p_actor->>'role', st.tenant_id,
    'storage_pv_credit.reset', 'energy_storage', st.id, st.name,
    jsonb_build_object('balance_kwh', v_balance), jsonb_build_object('balance_kwh', 0), '{}'::jsonb);

  RETURN jsonb_build_object('reset_kwh', v_balance, 'balance_kwh', 0);
END;
$function$;

REVOKE ALL ON FUNCTION public.book_storage_pv_credit(uuid, timestamptz, timestamptz, numeric, numeric, numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_storage_pv_credit(uuid, timestamptz, timestamptz, numeric, numeric, numeric) TO service_role;
REVOKE ALL ON FUNCTION public.reset_storage_pv_credit(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_storage_pv_credit(uuid, uuid, jsonb) TO service_role;

-- ELMI-Stationen werden nur vom Stations-Energiemanagement geregelt: keine Zuordnung zu Stromhandel oder Lastspitzenkappung.
CREATE OR REPLACE FUNCTION public.reject_elmi_storage_external_control()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.storage_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.energy_storages WHERE id = NEW.storage_id AND device_template = 'elmi_aio') THEN
    RAISE EXCEPTION 'elmi_storage_not_allowed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$function$;
-- <<< pv-credit-functions

DROP TRIGGER IF EXISTS arbitrage_strategies_reject_elmi ON public.arbitrage_strategies;
CREATE TRIGGER arbitrage_strategies_reject_elmi BEFORE INSERT OR UPDATE OF storage_id ON public.arbitrage_strategies
  FOR EACH ROW EXECUTE FUNCTION public.reject_elmi_storage_external_control();
DROP TRIGGER IF EXISTS peak_shaving_configs_reject_elmi ON public.peak_shaving_configs;
CREATE TRIGGER peak_shaving_configs_reject_elmi BEFORE INSERT OR UPDATE OF storage_id ON public.peak_shaving_configs
  FOR EACH ROW EXECUTE FUNCTION public.reject_elmi_storage_external_control();

-- Einrichtung der Station: PV-Konto, Akkukapazität und Wirkungsgrad kommen dazu; alles Übrige unverändert.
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

  v_before := jsonb_build_object(
    'data_source', cp.data_source, 'grid_fuse_a', v_fuse, 'station_limit_a', st.station_limit_a, 'ems_margin_kw', st.ems_margin_kw,
    'zero_ref_meter_id', st.zero_ref_meter_id, 'has_battery', st.has_battery, 'min_soc_pct', st.min_soc_pct,
    'zero_buffer_kw', st.zero_buffer_kw, 'ems_priority', st.ems_priority, 'ems_schedule', st.ems_schedule,
    'ems_pv_min_kw', st.ems_pv_min_kw, 'ems_pv_buffer_kw', st.ems_pv_buffer_kw,
    'min_setpoint_kw', st.min_setpoint_kw, 'min_setpoint_confirmed_at', st.min_setpoint_confirmed_at,
    'house_measure_mode', st.house_measure_mode, 'house_phase_bindings', st.house_phase_bindings)
    || jsonb_build_object('pv_credit_enabled', st.pv_credit_enabled, 'pv_credit_validity_hours', st.pv_credit_validity_hours,
      'pv_credit_deduct_vehicle', st.pv_credit_deduct_vehicle, 'capacity_kwh', st.capacity_kwh, 'efficiency_pct', st.efficiency_pct);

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
      'pv_credit_deduct_vehicle', st.pv_credit_deduct_vehicle, 'capacity_kwh', st.capacity_kwh, 'efficiency_pct', st.efficiency_pct);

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