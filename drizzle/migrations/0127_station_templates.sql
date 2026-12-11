-- v1.67.0 (Teil C): Vorlagen für Stationen. Die ELMI wird an der Vorlage erkannt, nicht mehr am Namen.
-- Wiederholbar: Tabelle/Spalten mit IF NOT EXISTS, Vorlagen per Upsert, Rückfüllung nur für Zeilen ohne Vorlage.

-- 1) Vorlagen mit den sicherheitsrelevanten Fähigkeiten (Zwilling von supabase/functions/_shared/stationTemplates.ts)
CREATE TABLE IF NOT EXISTS public.station_templates (
  key text PRIMARY KEY,
  name text NOT NULL,
  allowed_connections text[] NOT NULL,
  modbus_control boolean NOT NULL DEFAULT false,
  single_ocpp_profile boolean NOT NULL DEFAULT false,
  ocpp_profile_unit text,
  ocpp_profile_stack_level integer,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT station_templates_connections_check CHECK (
    cardinality(allowed_connections) > 0
    AND allowed_connections <@ ARRAY['modbus_only', 'modbus_ocpp_aicono', 'modbus_ocpp_external', 'ocpp_only']::text[]),
  CONSTRAINT station_templates_profile_unit_check CHECK (ocpp_profile_unit IS NULL OR ocpp_profile_unit IN ('W', 'A'))
);
GRANT SELECT ON public.station_templates TO authenticated;
GRANT ALL ON public.station_templates TO service_role;
ALTER TABLE public.station_templates ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users can read station templates" ON public.station_templates;
CREATE POLICY "Signed-in users can read station templates" ON public.station_templates FOR SELECT TO authenticated USING (true);

INSERT INTO public.station_templates (key, name, allowed_connections, modbus_control, single_ocpp_profile, ocpp_profile_unit, ocpp_profile_stack_level) VALUES
  ('elmi_aio_360', 'ELMI Power AiO 360', ARRAY['modbus_only', 'modbus_ocpp_aicono', 'modbus_ocpp_external', 'ocpp_only'], true, true, 'W', 0),
  ('ocpp_generic', 'Standard-Wallbox (OCPP)', ARRAY['ocpp_only'], false, false, NULL, NULL),
  ('modbus_generic', 'Standard-Wallbox (Modbus)', ARRAY['modbus_only', 'modbus_ocpp_aicono', 'modbus_ocpp_external'], true, false, NULL, NULL)
ON CONFLICT (key) DO UPDATE SET
  name = EXCLUDED.name, allowed_connections = EXCLUDED.allowed_connections, modbus_control = EXCLUDED.modbus_control,
  single_ocpp_profile = EXCLUDED.single_ocpp_profile, ocpp_profile_unit = EXCLUDED.ocpp_profile_unit,
  ocpp_profile_stack_level = EXCLUDED.ocpp_profile_stack_level, updated_at = now();

-- 2) Vorlage am Ladepunkt und an der Modbus-Gerätevorlage
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS station_template text;
ALTER TABLE public.charge_points DROP CONSTRAINT IF EXISTS charge_points_station_template_fkey;
ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_station_template_fkey FOREIGN KEY (station_template) REFERENCES public.station_templates(key);
COMMENT ON COLUMN public.charge_points.station_template IS 'Vorlage der Station (station_templates.key); leer = bewusst nicht eingestuft (z. B. markierter Doppel-Eintrag). Änderung nur über correct_station_template.';
ALTER TABLE public.wallbox_modbus_templates ADD COLUMN IF NOT EXISTS station_template text;
ALTER TABLE public.wallbox_modbus_templates DROP CONSTRAINT IF EXISTS wallbox_modbus_templates_station_template_fkey;
ALTER TABLE public.wallbox_modbus_templates ADD CONSTRAINT wallbox_modbus_templates_station_template_fkey FOREIGN KEY (station_template) REFERENCES public.station_templates(key);

-- >>> station-template-functions
-- Anbindung einer Station aus Regelquelle und OCPP-Verbindung (Zwilling von stationConnection in TypeScript).
CREATE OR REPLACE FUNCTION public.station_connection(p_data_source text, p_ocpp_link text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $fn$
  SELECT CASE
    WHEN COALESCE(p_data_source, '') <> 'loxone' THEN 'ocpp_only'
    WHEN p_ocpp_link = 'aicono' THEN 'modbus_ocpp_aicono'
    WHEN p_ocpp_link = 'external' THEN 'modbus_ocpp_external'
    ELSE 'modbus_only' END
$fn$;

-- Vorlage: beim Anlegen frei wählbar, danach nur über correct_station_template. Die Anbindung muss zur Vorlage passen.
-- Die beiden Standard-Vorlagen folgen der Regelquelle von selbst (kein Sicherheitsunterschied zwischen ihnen).
CREATE OR REPLACE FUNCTION public.enforce_station_template()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_allowed text[];
  v_correction boolean := COALESCE(current_setting('aicono.station_template_correction', true), '') = '1';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.station_template IS NULL AND NEW.controlled_by_charge_point_id IS NULL THEN
      NEW.station_template := CASE WHEN NEW.data_source = 'loxone' THEN 'modbus_generic' ELSE 'ocpp_generic' END;
    END IF;
  ELSIF NOT v_correction THEN
    IF NEW.station_template IS DISTINCT FROM OLD.station_template THEN
      RAISE EXCEPTION 'station_template_protected' USING ERRCODE = '42501';
    END IF;
    IF NEW.station_template IN ('ocpp_generic', 'modbus_generic') THEN
      NEW.station_template := CASE WHEN NEW.data_source = 'loxone' THEN 'modbus_generic' ELSE 'ocpp_generic' END;
    END IF;
  END IF;
  IF NEW.station_template IS NULL THEN RETURN NEW; END IF;
  SELECT allowed_connections INTO v_allowed FROM public.station_templates WHERE key = NEW.station_template;
  IF v_allowed IS NULL THEN RAISE EXCEPTION 'station_template_unknown' USING ERRCODE = '22023'; END IF;
  IF NOT (public.station_connection(NEW.data_source, NEW.ocpp_link) = ANY (v_allowed)) THEN
    RAISE EXCEPTION 'station_template_connection' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $fn$;

-- Vorlage korrigieren: nur Portal-Admins mit Schreibrecht „technical“, mit Begründung und Protokoll.
-- Weg von der ELMI nur ohne verknüpften Speicher; ein markierter Doppel-Eintrag bekommt nie eine Vorlage.
CREATE OR REPLACE FUNCTION public.correct_station_template(p_charge_point_id uuid, p_template text, p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  cp public.charge_points%ROWTYPE;
  v_old text;
BEGIN
  IF NOT COALESCE(public.can_portal_write(auth.uid(), 'technical'), false) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(COALESCE(p_reason, ''))) < 3 THEN RAISE EXCEPTION 'reason_required' USING ERRCODE = '22023'; END IF;
  SELECT * INTO cp FROM public.charge_points WHERE id = p_charge_point_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'charge_point_not_found' USING ERRCODE = '22023'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.station_templates WHERE key = p_template AND is_active) THEN
    RAISE EXCEPTION 'station_template_unknown' USING ERRCODE = '22023';
  END IF;
  IF cp.controlled_by_charge_point_id IS NOT NULL THEN
    RAISE EXCEPTION 'station_template_marked_entry' USING ERRCODE = '42501';
  END IF;
  v_old := cp.station_template;
  IF v_old IS NOT DISTINCT FROM p_template THEN
    RETURN jsonb_build_object('charge_point_id', cp.id, 'station_template', v_old, 'changed', false);
  END IF;
  IF v_old = 'elmi_aio_360' AND EXISTS (SELECT 1 FROM public.energy_storages s WHERE s.charge_point_id = cp.id) THEN
    RAISE EXCEPTION 'station_template_storage_linked' USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('aicono.station_template_correction', '1', true);
  UPDATE public.charge_points SET station_template = p_template WHERE id = cp.id;
  PERFORM set_config('aicono.station_template_correction', '0', true);
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), cp.tenant_id, 'charge_point.station_template', 'charge_point', cp.id, cp.name,
    jsonb_build_object('station_template', v_old), jsonb_build_object('station_template', p_template),
    jsonb_build_object('reason', left(btrim(p_reason), 500)));
  RETURN jsonb_build_object('charge_point_id', cp.id, 'station_template', p_template, 'changed', true);
END $fn$;
REVOKE ALL ON FUNCTION public.correct_station_template(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.correct_station_template(uuid, text, text) TO authenticated, service_role;
-- <<< station-template-functions

-- 3) Rückfüllung (einmalig, vor dem Schutz-Trigger wirksam über die Korrektur-Markierung dieser Transaktion).
-- ELMI = bisherige Erkennung (Hersteller/Modell) oder verknüpfter ELMI-Speicher. Ein OCPP-Eintrag derselben Station wie
-- eine Modbus-ELMI (markiert, oder Modbus-ELMI im selben Tenant) bleibt ohne Vorlage und wird nie als „Nur OCPP“ eingestuft.
SELECT set_config('aicono.station_template_correction', '1', true);
WITH e AS (
  SELECT cp.id, cp.tenant_id, cp.data_source, cp.controlled_by_charge_point_id,
    ((COALESCE(cp.vendor, '') || ' ' || COALESCE(cp.model, '')) ~* 'elmi'
      OR EXISTS (SELECT 1 FROM public.energy_storages s WHERE s.charge_point_id = cp.id AND s.device_template = 'elmi_aio')) AS elmi
  FROM public.charge_points cp
), t AS (
  SELECT e.id, CASE
    WHEN e.elmi AND (e.controlled_by_charge_point_id IS NOT NULL OR (e.data_source IS DISTINCT FROM 'loxone' AND EXISTS (
      SELECT 1 FROM e m WHERE m.tenant_id = e.tenant_id AND m.id <> e.id AND m.data_source = 'loxone' AND m.elmi))) THEN NULL
    WHEN e.controlled_by_charge_point_id IS NOT NULL THEN NULL
    WHEN e.elmi THEN 'elmi_aio_360'
    WHEN e.data_source = 'loxone' THEN 'modbus_generic'
    ELSE 'ocpp_generic' END AS tpl
  FROM e
)
UPDATE public.charge_points cp SET station_template = t.tpl
  FROM t WHERE t.id = cp.id AND cp.station_template IS NULL AND t.tpl IS NOT NULL;
UPDATE public.wallbox_modbus_templates SET station_template = 'elmi_aio_360'
  WHERE station_template IS NULL AND (COALESCE(vendor, '') || ' ' || COALESCE(model, '')) ~* 'elmi';
SELECT set_config('aicono.station_template_correction', '0', true);

-- 4) Trigger („zz“: nach dem Trigger, der die OCPP-Verbindung setzt)
DROP TRIGGER IF EXISTS trg_zz_enforce_station_template ON public.charge_points;
CREATE TRIGGER trg_zz_enforce_station_template BEFORE INSERT OR UPDATE OF station_template, data_source, ocpp_link ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.enforce_station_template();