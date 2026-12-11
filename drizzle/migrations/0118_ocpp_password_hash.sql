-- v1.66.1: OCPP-Passwort nur noch als Prüfwert.
-- Das Passwort einer Wallbox steht nicht mehr lesbar am Ladepunkt. Gespeichert wird ein SHA-256-Prüfwert in einer
-- Tabelle, die nur der Server liest. `charge_points.ocpp_password` bleibt als Eingang für neue Passwörter bestehen
-- und enthält danach nur einen zufälligen Platzhalter (eine ältere Server-Version lehnt damit ab, statt ohne
-- Passwort anzunehmen). Wiederholbar: bereits umgestellte Zeilen bleiben unverändert.

CREATE TABLE IF NOT EXISTS public.charge_point_ocpp_credentials (
  charge_point_id uuid PRIMARY KEY REFERENCES public.charge_points(id) ON DELETE CASCADE,
  password_hash text NOT NULL,
  rotated_at timestamptz NOT NULL DEFAULT now(),
  rotated_by uuid
);
ALTER TABLE public.charge_point_ocpp_credentials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.charge_point_ocpp_credentials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.charge_point_ocpp_credentials TO service_role;
COMMENT ON TABLE public.charge_point_ocpp_credentials IS 'SHA-256-Prüfwert des OCPP-Passworts je Ladepunkt. Keine Zugriffsregel für Browser-Rollen: nur der Server liest.';

ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS ocpp_password_set boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.charge_points.ocpp_password_set IS 'true, wenn ein Prüfwert in charge_point_ocpp_credentials liegt.';
COMMENT ON COLUMN public.charge_points.ocpp_password IS 'DEPRECATED als Speicher: nur Eingang für ein neues Passwort; danach steht hier ein zufälliger Platzhalter, der Prüfwert liegt in charge_point_ocpp_credentials.';

-- Bestehende Passwörter umstellen (vor dem Trigger, nur noch nicht umgestellte Zeilen).
SELECT set_config('aicono.ocpp_password_marker', '1', true);
INSERT INTO public.charge_point_ocpp_credentials (charge_point_id, password_hash)
SELECT id, encode(sha256(convert_to(ocpp_password, 'UTF8')), 'hex')
FROM public.charge_points
WHERE ocpp_password IS NOT NULL AND ocpp_password <> '' AND NOT ocpp_password_set
ON CONFLICT (charge_point_id) DO NOTHING;
UPDATE public.charge_points
SET ocpp_password = 'stored:' || gen_random_uuid()::text, ocpp_password_set = true
WHERE ocpp_password IS NOT NULL AND ocpp_password <> '' AND NOT ocpp_password_set;
SELECT set_config('aicono.ocpp_password_marker', '', true);

-- Jedes neu geschriebene Passwort wird sofort zum Prüfwert; das Entfernen löscht den Prüfwert.
CREATE OR REPLACE FUNCTION public.store_charge_point_ocpp_password()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF COALESCE(current_setting('aicono.ocpp_password_marker', true), '') = '1' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND NEW.ocpp_password IS NOT DISTINCT FROM OLD.ocpp_password THEN RETURN NULL; END IF;

  PERFORM set_config('aicono.ocpp_password_marker', '1', true);
  IF NEW.ocpp_password IS NULL OR NEW.ocpp_password = '' THEN
    DELETE FROM public.charge_point_ocpp_credentials WHERE charge_point_id = NEW.id;
    UPDATE public.charge_points SET ocpp_password = NULL, ocpp_password_set = false
      WHERE id = NEW.id AND (ocpp_password_set OR ocpp_password IS NOT NULL);
  ELSE
    INSERT INTO public.charge_point_ocpp_credentials (charge_point_id, password_hash, rotated_at, rotated_by)
    VALUES (NEW.id, encode(sha256(convert_to(NEW.ocpp_password, 'UTF8')), 'hex'), now(), auth.uid())
    ON CONFLICT (charge_point_id) DO UPDATE
      SET password_hash = EXCLUDED.password_hash, rotated_at = EXCLUDED.rotated_at, rotated_by = EXCLUDED.rotated_by;
    UPDATE public.charge_points SET ocpp_password = 'stored:' || gen_random_uuid()::text, ocpp_password_set = true WHERE id = NEW.id;
  END IF;
  PERFORM set_config('aicono.ocpp_password_marker', '', true);

  -- Direkte Änderungen (nicht über die Funktion „Neu erzeugen“, die selbst protokolliert) festhalten, ohne das Passwort.
  IF TG_OP = 'UPDATE' AND auth.uid() IS NOT NULL THEN
    INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
    VALUES (auth.uid(), NEW.tenant_id,
      CASE WHEN NEW.ocpp_password IS NULL OR NEW.ocpp_password = '' THEN 'charge_point.ocpp_password_removed' ELSE 'charge_point.ocpp_password_set' END,
      'charge_point', NEW.id, NEW.name, NULL, NULL, jsonb_build_object('via', 'direct'));
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS trg_store_charge_point_ocpp_password ON public.charge_points;
CREATE TRIGGER trg_store_charge_point_ocpp_password
AFTER INSERT OR UPDATE OF ocpp_password, auth_required ON public.charge_points
FOR EACH ROW EXECUTE FUNCTION public.store_charge_point_ocpp_password();

-- Der Platzhalter ist kein Passwort: `ocpp_password_set` darf nicht von Hand gesetzt werden.
CREATE OR REPLACE FUNCTION public.protect_charge_point_ocpp_password_set()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF COALESCE(current_setting('aicono.ocpp_password_marker', true), '') = '1' THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.ocpp_password_set := false;
  ELSIF NEW.ocpp_password_set IS DISTINCT FROM OLD.ocpp_password_set THEN
    NEW.ocpp_password_set := OLD.ocpp_password_set;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_protect_charge_point_ocpp_password_set ON public.charge_points;
CREATE TRIGGER trg_protect_charge_point_ocpp_password_set
BEFORE INSERT OR UPDATE ON public.charge_points
FOR EACH ROW EXECUTE FUNCTION public.protect_charge_point_ocpp_password_set();