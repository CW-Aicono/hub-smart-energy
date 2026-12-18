-- v1.66.0 (Teil B, Schritt 1): Anbindung der Station an OCPP (ocpp_link) und Ladevorgänge aus Modbus. Wiederholbar.

-- 1) Anbindung: data_source bleibt die Quelle der Regelung, ocpp_link sagt, wohin die Station per OCPP verbunden ist.
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS ocpp_link text;
COMMENT ON COLUMN public.charge_points.ocpp_link IS 'OCPP-Verbindung der Station: none (kein OCPP), aicono (OCPP an AICONO), external (OCPP an ein fremdes Backend). Ohne Modbus-Regelung immer aicono';
UPDATE public.charge_points SET ocpp_link = CASE WHEN data_source = 'loxone' THEN 'none' ELSE 'aicono' END WHERE ocpp_link IS NULL;
-- Kein NOT NULL an der Spalte: der Trigger füllt den Wert beim Anlegen, die CHECK-Regel verlangt ihn danach.
ALTER TABLE public.charge_points DROP CONSTRAINT IF EXISTS charge_points_ocpp_link_check;
ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_ocpp_link_check CHECK (ocpp_link IS NOT NULL AND ocpp_link IN ('none', 'aicono', 'external'));

-- 2) Ladevorgänge: Herkunft und Zusatzwerte der aus Modbus gebildeten Ladevorgänge
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'ocpp';
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS energy_source text;
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS peak_power_kw numeric;
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS ev_soc_start_pct numeric;
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS ev_soc_end_pct numeric;
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS modbus_state jsonb;
COMMENT ON COLUMN public.charging_sessions.source IS 'ocpp = von der Wallbox gemeldet; modbus = von AICONO aus Registerwerten gebildet (Information, nicht eichrechtskonform, nie abgerechnet)';
COMMENT ON COLUMN public.charging_sessions.energy_source IS 'Nur source = modbus: meter = Energiezähler des Ladepunkts (1310/1360), power_integral = Ersatz aus der Leistung über die Zeit';
ALTER TABLE public.charging_sessions DROP CONSTRAINT IF EXISTS charging_sessions_source_check;
ALTER TABLE public.charging_sessions ADD CONSTRAINT charging_sessions_source_check CHECK (source IN ('ocpp', 'modbus'));
ALTER TABLE public.charging_sessions DROP CONSTRAINT IF EXISTS charging_sessions_energy_source_check;
ALTER TABLE public.charging_sessions ADD CONSTRAINT charging_sessions_energy_source_check CHECK (energy_source IS NULL OR energy_source IN ('meter', 'power_integral'));
-- Höchstens ein offener Ladevorgang aus Modbus je Anschluss
CREATE UNIQUE INDEX IF NOT EXISTS charging_sessions_open_modbus_key ON public.charging_sessions (charge_point_id, connector_id) WHERE source = 'modbus' AND status = 'active';
CREATE INDEX IF NOT EXISTS idx_charging_sessions_source_modbus ON public.charging_sessions (charge_point_id, start_time DESC) WHERE source = 'modbus';

-- >>> station-link-functions
-- Anbindung füllen und prüfen: ohne Modbus-Regelung ist die Station immer per OCPP an AICONO angebunden.
CREATE OR REPLACE FUNCTION public.enforce_charge_point_ocpp_link()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.ocpp_link IS NULL THEN
      NEW.ocpp_link := CASE WHEN NEW.data_source = 'loxone' THEN 'none' ELSE 'aicono' END;
    END IF;
  ELSIF NEW.data_source IS DISTINCT FROM OLD.data_source AND NEW.ocpp_link IS NOT DISTINCT FROM OLD.ocpp_link THEN
    -- Wechsel der Regelung ohne ausdrückliche Wahl: der Standard der neuen Regelung
    NEW.ocpp_link := CASE WHEN NEW.data_source = 'loxone' THEN 'none' ELSE 'aicono' END;
  END IF;
  IF NEW.ocpp_link IS NULL OR NEW.ocpp_link NOT IN ('none', 'aicono', 'external') THEN
    RAISE EXCEPTION 'ocpp_link_invalid' USING ERRCODE = '22023';
  END IF;
  IF NEW.data_source IS DISTINCT FROM 'loxone' AND NEW.ocpp_link <> 'aicono' THEN
    RAISE EXCEPTION 'ocpp_link_requires_modbus' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.ocpp_link IS DISTINCT FROM OLD.ocpp_link THEN
    INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
    VALUES (auth.uid(), NEW.tenant_id, 'charge_point.ocpp_link', 'charge_point', NEW.id, NEW.name,
      jsonb_build_object('ocpp_link', OLD.ocpp_link), jsonb_build_object('ocpp_link', NEW.ocpp_link), '{}'::jsonb);
  END IF;
  RETURN NEW;
END $$;

-- Ladevorgänge aus Modbus: kein Ladenutzer, keine OCPP-Transaktion, nie an einer Station mit OCPP an AICONO (dort zählt OCPP).
CREATE OR REPLACE FUNCTION public.enforce_modbus_charging_session()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_link text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.source IS DISTINCT FROM OLD.source THEN
    RAISE EXCEPTION 'session_source_immutable' USING ERRCODE = '22023';
  END IF;
  IF NEW.source <> 'modbus' THEN RETURN NEW; END IF;
  IF NEW.id_tag IS NOT NULL OR NEW.transaction_id IS NOT NULL THEN
    RAISE EXCEPTION 'modbus_session_no_user' USING ERRCODE = '22023';
  END IF;
  IF TG_OP = 'INSERT' THEN
    SELECT ocpp_link INTO v_link FROM public.charge_points WHERE id = NEW.charge_point_id;
    IF v_link IS NULL THEN RAISE EXCEPTION 'modbus_session_needs_station' USING ERRCODE = '22023'; END IF;
    IF v_link = 'aicono' THEN RAISE EXCEPTION 'modbus_session_ocpp_linked' USING ERRCODE = '22023'; END IF;
  END IF;
  RETURN NEW;
END $$;

-- Ladevorgänge aus Modbus werden nie abgerechnet.
CREATE OR REPLACE FUNCTION public.reject_modbus_session_invoicing()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.charging_sessions s WHERE s.id = NEW.session_id AND s.source = 'modbus') THEN
    RAISE EXCEPTION 'modbus_session_not_billable' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
-- <<< station-link-functions

REVOKE ALL ON FUNCTION public.enforce_charge_point_ocpp_link() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_modbus_charging_session() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reject_modbus_session_invoicing() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_enforce_charge_point_ocpp_link ON public.charge_points;
CREATE TRIGGER trg_enforce_charge_point_ocpp_link BEFORE INSERT OR UPDATE OF data_source, ocpp_link ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.enforce_charge_point_ocpp_link();
DROP TRIGGER IF EXISTS trg_enforce_modbus_charging_session ON public.charging_sessions;
CREATE TRIGGER trg_enforce_modbus_charging_session BEFORE INSERT OR UPDATE ON public.charging_sessions
  FOR EACH ROW EXECUTE FUNCTION public.enforce_modbus_charging_session();
DROP TRIGGER IF EXISTS trg_reject_modbus_session_invoicing ON public.charging_invoice_sessions;
CREATE TRIGGER trg_reject_modbus_session_invoicing BEFORE INSERT OR UPDATE OF session_id ON public.charging_invoice_sessions
  FOR EACH ROW EXECUTE FUNCTION public.reject_modbus_session_invoicing();
