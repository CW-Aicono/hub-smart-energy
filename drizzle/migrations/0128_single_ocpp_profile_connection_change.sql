-- v1.69.0: Ein gemeinsames OCPP-Profil für Stationen mit nur einem Ladeprofil (ELMI „Nur OCPP an AICONO“),
-- statische Grenze am Ladepunkt und feste Reihenfolge beim Wechsel der Anbindung. Wiederholbar.

-- 1) Statische Grenze (Absicherung − Reserve) für Stationen ohne Modbus-Regelung
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS ocpp_static_limit jsonb;
COMMENT ON COLUMN public.charge_points.ocpp_static_limit IS
  'Statische Grenze einer Ein-Profil-Station ohne Modbus: {enabled, fuse_a, reserve_kw}. Fließt als Absicherung − Reserve in das eine OCPP-Profil.';

CREATE OR REPLACE FUNCTION public.ocpp_static_limit_valid(p jsonb)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE v_fuse numeric; v_reserve numeric;
BEGIN
  IF p IS NULL THEN RETURN true; END IF;
  IF jsonb_typeof(p) <> 'object' OR jsonb_typeof(p->'enabled') IS DISTINCT FROM 'boolean' THEN RETURN false; END IF;
  IF p ? 'fuse_a' AND jsonb_typeof(p->'fuse_a') NOT IN ('number', 'null') THEN RETURN false; END IF;
  IF p ? 'reserve_kw' AND jsonb_typeof(p->'reserve_kw') NOT IN ('number', 'null') THEN RETURN false; END IF;
  v_fuse := CASE WHEN jsonb_typeof(p->'fuse_a') = 'number' THEN (p->>'fuse_a')::numeric END;
  v_reserve := CASE WHEN jsonb_typeof(p->'reserve_kw') = 'number' THEN (p->>'reserve_kw')::numeric END;
  IF v_fuse IS NOT NULL AND (v_fuse < 1 OR v_fuse > 2000) THEN RETURN false; END IF;
  IF v_reserve IS NOT NULL AND (v_reserve < 0 OR v_reserve > 1000) THEN RETURN false; END IF;
  -- Eingeschaltet nur mit Absicherung, und die Reserve muss kleiner sein als die Leistung der Absicherung.
  IF (p->>'enabled')::boolean THEN
    IF v_fuse IS NULL THEN RETURN false; END IF;
    IF COALESCE(v_reserve, 0) >= round(sqrt(3) * 400 * v_fuse) / 1000 THEN RETURN false; END IF;
  END IF;
  RETURN true;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charge_points_ocpp_static_limit_check' AND conrelid = 'public.charge_points'::regclass) THEN
    ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_ocpp_static_limit_check CHECK (public.ocpp_static_limit_valid(ocpp_static_limit));
  END IF;
END $$;

-- 2) An Ein-Profil-Stationen ohne Modbus ist nur das eine gemeinsame Profil erlaubt (Anschluss 0, Stufe und Einheit der Vorlage).
--    Die Sperre für Stationen mit Modbus-Regelung und markierte Einträge (Migration 0115) bleibt unverändert daneben bestehen.
CREATE OR REPLACE FUNCTION public.reject_non_single_ocpp_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_unit text; v_level integer; v_profile jsonb;
BEGIN
  IF NOT (NEW.command = 'SetChargingProfile'
     OR (NEW.command = 'ChangeConfiguration' AND COALESCE(NEW.payload->>'key', '') ~* '(current|power|ampere|chargerate)')) THEN
    RETURN NEW;
  END IF;
  SELECT t.ocpp_profile_unit, t.ocpp_profile_stack_level INTO v_unit, v_level
    FROM public.charge_points cp JOIN public.station_templates t ON t.key = cp.station_template
   WHERE cp.ocpp_id = NEW.charge_point_ocpp_id AND t.single_ocpp_profile
     AND NOT public.charge_point_modbus_controlled(cp.data_source, cp.controlled_by_charge_point_id)
   LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NEW.command <> 'SetChargingProfile' THEN
    RAISE EXCEPTION 'ocpp_single_profile_only' USING ERRCODE = '42501';
  END IF;
  v_profile := NEW.payload->'csChargingProfiles';
  IF COALESCE(NEW.payload->>'connectorId', '') <> '0'
     OR COALESCE(v_profile->>'chargingProfileId', '') <> '1'
     OR COALESCE(v_profile->>'chargingProfilePurpose', '') <> 'ChargePointMaxProfile'
     OR COALESCE(v_profile->>'stackLevel', '') IS DISTINCT FROM v_level::text
     OR COALESCE(v_profile->'chargingSchedule'->>'chargingRateUnit', '') IS DISTINCT FROM v_unit
     OR jsonb_array_length(COALESCE(v_profile->'chargingSchedule'->'chargingSchedulePeriod', '[]'::jsonb)) <> 1 THEN
    RAISE EXCEPTION 'ocpp_single_profile_only' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_reject_non_single_ocpp_profile ON public.pending_ocpp_commands;
CREATE TRIGGER trg_reject_non_single_ocpp_profile BEFORE INSERT ON public.pending_ocpp_commands
  FOR EACH ROW EXECUTE FUNCTION public.reject_non_single_ocpp_profile();

-- 3) Wechsel der Anbindung: feste Reihenfolge auf jedem Weg
--    OCPP → Modbus: erst sind alle Ladeprofile von AICONO gelöscht (kein Merkeintrag mehr).
--    Modbus → OCPP an einer Ein-Profil-Station: erst sind Heartbeat und Regelung der Station aus und der Sollwert steht auf 0.
CREATE OR REPLACE FUNCTION public.enforce_station_connection_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.data_source IS NOT DISTINCT FROM OLD.data_source THEN RETURN NEW; END IF;
  IF NEW.data_source = 'loxone' THEN
    IF EXISTS (SELECT 1 FROM public.charge_point_active_profile p WHERE p.charge_point_id = NEW.id) THEN
      RAISE EXCEPTION 'ocpp_profiles_active' USING ERRCODE = '42501',
        HINT = 'Erst alle Ladeprofile von AICONO an der Station löschen, dann auf Modbus-Regelung umstellen.';
    END IF;
  ELSIF OLD.data_source = 'loxone'
     AND EXISTS (SELECT 1 FROM public.station_templates t WHERE t.key = NEW.station_template AND t.single_ocpp_profile) THEN
    IF EXISTS (SELECT 1 FROM public.energy_storages s WHERE s.charge_point_id = NEW.id
               AND (COALESCE(s.heartbeat_enabled, false) OR s.control_mode IS DISTINCT FROM 'monitor_only' OR COALESCE(s.last_setpoint_kw, 0) <> 0)) THEN
      RAISE EXCEPTION 'station_control_active' USING ERRCODE = '42501',
        HINT = 'Erst Heartbeat stoppen, Sollwert 0 senden und die Regelung der Station ausschalten, dann auf OCPP umstellen.';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_station_connection_change ON public.charge_points;
CREATE TRIGGER trg_enforce_station_connection_change BEFORE UPDATE OF data_source ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.enforce_station_connection_change();

-- 4) Nach dem Wechsel auf „Nur OCPP“ lässt sich die Regelung über Modbus nicht wieder einschalten, solange die Anbindung so bleibt.
CREATE OR REPLACE FUNCTION public.enforce_storage_station_not_ocpp_only()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.charge_point_id IS NULL
     OR NOT (COALESCE(NEW.heartbeat_enabled, false) OR NEW.control_mode IS DISTINCT FROM 'monitor_only') THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE'
     AND NEW.heartbeat_enabled IS NOT DISTINCT FROM OLD.heartbeat_enabled
     AND NEW.control_mode IS NOT DISTINCT FROM OLD.control_mode
     AND NEW.charge_point_id IS NOT DISTINCT FROM OLD.charge_point_id THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM public.charge_points cp JOIN public.station_templates t ON t.key = cp.station_template
              WHERE cp.id = NEW.charge_point_id AND t.single_ocpp_profile AND cp.data_source IS DISTINCT FROM 'loxone') THEN
    RAISE EXCEPTION 'station_ocpp_only_no_modbus_control' USING ERRCODE = '42501',
      HINT = 'Die Station ist nur per OCPP angebunden. Regelung über Modbus erst nach dem Wechsel der Anbindung.';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_enforce_storage_station_not_ocpp_only ON public.energy_storages;
CREATE TRIGGER trg_enforce_storage_station_not_ocpp_only BEFORE INSERT OR UPDATE OF heartbeat_enabled, control_mode, charge_point_id ON public.energy_storages
  FOR EACH ROW EXECUTE FUNCTION public.enforce_storage_station_not_ocpp_only();