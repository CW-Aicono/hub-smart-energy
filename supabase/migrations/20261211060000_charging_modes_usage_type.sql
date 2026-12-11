-- v1.65.0: Lademodi je Anschluss, Nutzung privat/öffentlich, Markierung „geregelt durch Station“. Wiederholbar.

-- 1) Spalten
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS usage_type text NOT NULL DEFAULT 'private';
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS controlled_by_charge_point_id uuid REFERENCES public.charge_points(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_charge_points_controlled_by ON public.charge_points (controlled_by_charge_point_id) WHERE controlled_by_charge_point_id IS NOT NULL;
COMMENT ON COLUMN public.charge_points.usage_type IS 'Nutzung: private oder public. Steuert nur die Regelung (öffentlich = immer Sofortladen), nicht Zugang, Abrechnung oder rechtliche Einstufung';
COMMENT ON COLUMN public.charge_points.controlled_by_charge_point_id IS 'Markierung: dieser Eintrag ist dieselbe physische Station wie der verwiesene Modbus-Ladepunkt und bekommt keine OCPP-Ladeprofile';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charge_points_usage_type_check') THEN
    ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_usage_type_check CHECK (usage_type IN ('private', 'public'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'charge_point_connectors_charging_mode_check') THEN
    ALTER TABLE public.charge_point_connectors ADD CONSTRAINT charge_point_connectors_charging_mode_check
      CHECK (charging_mode IN ('immediate', 'pv_surplus_only', 'pv_priority')) NOT VALID;
  END IF;
END $$;

-- 2) Merkeinträge der Regler: eindeutiger Schlüssel mit Quelle, damit sich PV, Lastmanagement und Leistungsgrenze nicht überschreiben
ALTER TABLE public.charge_point_active_profile DROP CONSTRAINT IF EXISTS charge_point_active_profile_charge_point_id_connector_id_pr_key;
ALTER TABLE public.charge_point_active_profile DROP CONSTRAINT IF EXISTS charge_point_active_profile_source_check;
ALTER TABLE public.charge_point_active_profile ADD CONSTRAINT charge_point_active_profile_source_check
  CHECK (source IN ('power_limit', 'dlm', 'dlm_realtime', 'pv_surplus', 'cheap_charging', 'grid_curtailment', 'manual'));
CREATE UNIQUE INDEX IF NOT EXISTS charge_point_active_profile_cp_conn_purpose_source_key
  ON public.charge_point_active_profile (charge_point_id, connector_id, profile_purpose, source);

-- 3) Markierung für den alten OCPP-Eintrag der ELMI in Staging setzen (vor dem Schutz-Trigger; in Live fehlt die Zeile, dann passiert nichts)
UPDATE public.charge_points c
   SET controlled_by_charge_point_id = '8ae1e377-7f97-497a-b2d1-389e42ef3d50'
 WHERE c.id = 'd760b327-9454-4537-9867-9be394c49b1d'
   AND c.controlled_by_charge_point_id IS NULL
   AND EXISTS (SELECT 1 FROM public.charge_points s WHERE s.id = '8ae1e377-7f97-497a-b2d1-389e42ef3d50' AND s.data_source = 'loxone');

-- >>> charging-mode-functions
-- Geregelt über Modbus: Modbus-Ladepunkt oder ausdrücklich markierter Eintrag derselben Station.
CREATE OR REPLACE FUNCTION public.charge_point_modbus_controlled(p_data_source text, p_controlled_by uuid)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(p_data_source, '') = 'loxone' OR p_controlled_by IS NOT NULL
$$;

CREATE OR REPLACE FUNCTION public.can_admin_charge_point(p_tenant_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    (p_tenant_id = public.get_user_tenant_id() AND public.has_role(auth.uid(), 'admin'::public.app_role))
    OR public.can_portal_write(auth.uid(), 'technical'))
$$;
REVOKE ALL ON FUNCTION public.can_admin_charge_point(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_admin_charge_point(uuid) TO authenticated, service_role;

-- Regeln für den Lademodus gelten bei jeder Änderung, auch an den Funktionen vorbei.
CREATE OR REPLACE FUNCTION public.enforce_connector_charging_mode()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE cp public.charge_points%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.charging_mode IS NOT DISTINCT FROM OLD.charging_mode THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' AND NEW.charging_mode = 'immediate' THEN RETURN NEW; END IF;
  IF NEW.charging_mode NOT IN ('immediate', 'pv_surplus_only', 'pv_priority') THEN
    RAISE EXCEPTION 'charging_mode_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO cp FROM public.charge_points WHERE id = NEW.charge_point_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  -- Zurück auf Sofortladen ist immer erlaubt (z. B. beim Wechsel auf „öffentlich“).
  IF NEW.charging_mode <> 'immediate' AND public.charge_point_modbus_controlled(cp.data_source, cp.controlled_by_charge_point_id) THEN
    RAISE EXCEPTION 'charging_mode_station_controlled' USING ERRCODE = '42501';
  END IF;
  IF NEW.charging_mode <> 'immediate' AND cp.usage_type = 'public' THEN
    RAISE EXCEPTION 'charging_mode_public_immediate_only' USING ERRCODE = '42501';
  END IF;
  IF NEW.charging_mode = 'pv_surplus_only' AND cp.supports_charging_profile IS FALSE THEN
    RAISE EXCEPTION 'charging_mode_needs_charging_profile' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), cp.tenant_id, 'charge_point_connector.charging_mode', 'charge_point', cp.id, cp.name,
    jsonb_build_object('charging_mode', CASE WHEN TG_OP = 'UPDATE' THEN OLD.charging_mode END),
    jsonb_build_object('charging_mode', NEW.charging_mode),
    jsonb_build_object('connector_id', NEW.connector_id));
  RETURN NEW;
END $$;

-- Nutzung privat/öffentlich: öffentlich erzwingt Sofortladen und schaltet das Günstig-Laden des Ladepunkts aus.
CREATE OR REPLACE FUNCTION public.enforce_charge_point_usage_type()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.usage_type = 'public' THEN
    NEW.cheap_charging_schedule := COALESCE(NEW.cheap_charging_schedule, '{}'::jsonb) || jsonb_build_object('enabled', false);
    NEW.energy_settings := COALESCE(NEW.energy_settings, '{}'::jsonb) || jsonb_build_object('cheap_charging_mode', false);
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.usage_type IS DISTINCT FROM OLD.usage_type THEN
    INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
    VALUES (auth.uid(), NEW.tenant_id, 'charge_point.usage_type', 'charge_point', NEW.id, NEW.name,
      jsonb_build_object('usage_type', OLD.usage_type), jsonb_build_object('usage_type', NEW.usage_type), '{}'::jsonb);
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.apply_charge_point_usage_type()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.usage_type = 'public' THEN
    UPDATE public.charge_point_connectors SET charging_mode = 'immediate'
     WHERE charge_point_id = NEW.id AND charging_mode <> 'immediate';
  END IF;
  RETURN NULL;
END $$;

-- Die Markierung ist selbst geschützt: nur Portal-Admins (technisch) oder das Zusammenführen dürfen sie ändern.
CREATE OR REPLACE FUNCTION public.protect_charge_point_controlled_by()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_source text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.controlled_by_charge_point_id IS NOT DISTINCT FROM OLD.controlled_by_charge_point_id THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' AND NEW.controlled_by_charge_point_id IS NULL THEN RETURN NEW; END IF;
  IF COALESCE(current_setting('aicono.merge_charge_point', true), '') <> '1'
     AND NOT COALESCE(public.can_portal_write(auth.uid(), 'technical'), false) THEN
    RAISE EXCEPTION 'controlled_by_forbidden' USING ERRCODE = '42501';
  END IF;
  IF NEW.controlled_by_charge_point_id IS NOT NULL THEN
    IF NEW.controlled_by_charge_point_id = NEW.id THEN
      RAISE EXCEPTION 'controlled_by_self' USING ERRCODE = '22023';
    END IF;
    SELECT data_source INTO v_source FROM public.charge_points WHERE id = NEW.controlled_by_charge_point_id;
    IF v_source IS DISTINCT FROM 'loxone' THEN
      RAISE EXCEPTION 'controlled_by_needs_modbus_station' USING ERRCODE = '22023';
    END IF;
  END IF;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), NEW.tenant_id, 'charge_point.controlled_by', 'charge_point', NEW.id, NEW.name,
    jsonb_build_object('controlled_by_charge_point_id', CASE WHEN TG_OP = 'UPDATE' THEN OLD.controlled_by_charge_point_id END),
    jsonb_build_object('controlled_by_charge_point_id', NEW.controlled_by_charge_point_id), '{}'::jsonb);
  RETURN NEW;
END $$;

-- Zentrale Sperre: der OCPP-Server sendet jeden Befehl aus der Warteschlange, ohne die Anbindung zu kennen.
CREATE OR REPLACE FUNCTION public.reject_power_command_for_station_controlled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_blocked boolean;
BEGIN
  IF NEW.command = 'SetChargingProfile'
     OR (NEW.command = 'ChangeConfiguration'
         AND COALESCE(NEW.payload->>'key', '') ~* '(current|power|ampere|chargerate)') THEN
    SELECT bool_or(public.charge_point_modbus_controlled(cp.data_source, cp.controlled_by_charge_point_id)) INTO v_blocked
      FROM public.charge_points cp WHERE cp.ocpp_id = NEW.charge_point_ocpp_id;
    IF COALESCE(v_blocked, false) THEN
      RAISE EXCEPTION 'ocpp_power_command_station_controlled' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Mindestleistung des PV-Ladens: neue oder geänderte Werte nicht unter 6 A dreiphasig (4.140 W).
CREATE OR REPLACE FUNCTION public.enforce_solar_min_charge_power()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.min_charge_power_w < 4140
     AND (TG_OP = 'INSERT' OR NEW.min_charge_power_w IS DISTINCT FROM OLD.min_charge_power_w) THEN
    RAISE EXCEPTION 'min_charge_power_below_6a' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.set_connector_charging_mode(p_connector_id uuid, p_mode text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_cp uuid; v_tenant uuid;
BEGIN
  SELECT cp.id, cp.tenant_id INTO v_cp, v_tenant
    FROM public.charge_point_connectors c JOIN public.charge_points cp ON cp.id = c.charge_point_id
   WHERE c.id = p_connector_id;
  IF v_cp IS NULL OR NOT public.can_admin_charge_point(v_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  UPDATE public.charge_point_connectors SET charging_mode = p_mode WHERE id = p_connector_id;
  RETURN jsonb_build_object('charge_point_id', v_cp, 'charging_mode', p_mode);
END $$;

CREATE OR REPLACE FUNCTION public.set_charge_point_usage_type(p_charge_point_id uuid, p_usage_type text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.charge_points WHERE id = p_charge_point_id;
  IF v_tenant IS NULL OR NOT public.can_admin_charge_point(v_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_usage_type NOT IN ('private', 'public') THEN
    RAISE EXCEPTION 'usage_type_invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.charge_points SET usage_type = p_usage_type WHERE id = p_charge_point_id;
  RETURN jsonb_build_object('charge_point_id', p_charge_point_id, 'usage_type', p_usage_type);
END $$;
-- <<< charging-mode-functions

REVOKE ALL ON FUNCTION public.set_connector_charging_mode(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_connector_charging_mode(uuid, text) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_charge_point_usage_type(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_charge_point_usage_type(uuid, text) TO authenticated, service_role;

-- 4) Trigger
DROP TRIGGER IF EXISTS trg_enforce_connector_charging_mode ON public.charge_point_connectors;
CREATE TRIGGER trg_enforce_connector_charging_mode BEFORE INSERT OR UPDATE OF charging_mode ON public.charge_point_connectors
  FOR EACH ROW EXECUTE FUNCTION public.enforce_connector_charging_mode();
DROP TRIGGER IF EXISTS trg_enforce_charge_point_usage_type ON public.charge_points;
CREATE TRIGGER trg_enforce_charge_point_usage_type BEFORE INSERT OR UPDATE OF usage_type, cheap_charging_schedule, energy_settings ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.enforce_charge_point_usage_type();
DROP TRIGGER IF EXISTS trg_apply_charge_point_usage_type ON public.charge_points;
CREATE TRIGGER trg_apply_charge_point_usage_type AFTER UPDATE OF usage_type ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.apply_charge_point_usage_type();
DROP TRIGGER IF EXISTS trg_protect_charge_point_controlled_by ON public.charge_points;
CREATE TRIGGER trg_protect_charge_point_controlled_by BEFORE INSERT OR UPDATE OF controlled_by_charge_point_id ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.protect_charge_point_controlled_by();
DROP TRIGGER IF EXISTS trg_reject_power_command_station_controlled ON public.pending_ocpp_commands;
CREATE TRIGGER trg_reject_power_command_station_controlled BEFORE INSERT ON public.pending_ocpp_commands
  FOR EACH ROW EXECUTE FUNCTION public.reject_power_command_for_station_controlled();
DROP TRIGGER IF EXISTS trg_enforce_solar_min_charge_power ON public.solar_charging_config;
CREATE TRIGGER trg_enforce_solar_min_charge_power BEFORE INSERT OR UPDATE OF min_charge_power_w ON public.solar_charging_config
  FOR EACH ROW EXECUTE FUNCTION public.enforce_solar_min_charge_power();

-- 5) Zugriffsregel der Anschlüsse: Tenant-Prüfung statt nur Rolle; Portal-Zugriff über can_portal_write
DROP POLICY IF EXISTS "Admins can manage connectors" ON public.charge_point_connectors;
DROP POLICY IF EXISTS "Tenant admins can manage own connectors" ON public.charge_point_connectors;
CREATE POLICY "Tenant admins can manage own connectors" ON public.charge_point_connectors
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.charge_points cp WHERE cp.id = charge_point_connectors.charge_point_id AND public.can_admin_charge_point(cp.tenant_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.charge_points cp WHERE cp.id = charge_point_connectors.charge_point_id AND public.can_admin_charge_point(cp.tenant_id)));
