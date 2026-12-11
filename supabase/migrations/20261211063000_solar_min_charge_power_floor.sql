-- v1.65.1: PV-Mindestleistung überall mindestens 6 A dreiphasig (4.140 W). Wiederholbar.
-- Der Regler rechnet seit v1.65.0 schon mit 4.140 W; gespeicherte Werte darunter werden angeglichen,
-- der alte Wert bleibt im Audit erhalten. Am Regelverhalten ändert das nichts.

-- 1) Alte Werte anheben und den bisherigen Wert protokollieren
WITH old AS (
  SELECT id, tenant_id, min_charge_power_w FROM public.solar_charging_config
   WHERE min_charge_power_w < 4140 FOR UPDATE
), upd AS (
  UPDATE public.solar_charging_config s SET min_charge_power_w = 4140
    FROM old WHERE s.id = old.id RETURNING s.id
)
INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
SELECT NULL, old.tenant_id, 'solar_charging_config.min_charge_power_raised', 'solar_charging_config', old.id, 'PV-Überschussladen',
       jsonb_build_object('min_charge_power_w', old.min_charge_power_w), jsonb_build_object('min_charge_power_w', 4140),
       jsonb_build_object('reason', 'below_6a', 'migration', '0116')
  FROM old JOIN upd ON upd.id = old.id;

-- 2) Standardwert und feste Untergrenze, damit kein Weg mehr einen kleineren Wert speichert
ALTER TABLE public.solar_charging_config ALTER COLUMN min_charge_power_w SET DEFAULT 4140;
ALTER TABLE public.solar_charging_config DROP CONSTRAINT IF EXISTS solar_charging_config_min_charge_power_check;
ALTER TABLE public.solar_charging_config ADD CONSTRAINT solar_charging_config_min_charge_power_check CHECK (min_charge_power_w >= 4140);

-- 3) Der Trigger lehnt jetzt jeden Wert unter 6 A ab (vorher nur neue oder geänderte Werte)
CREATE OR REPLACE FUNCTION public.enforce_solar_min_charge_power()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.min_charge_power_w < 4140 THEN
    RAISE EXCEPTION 'min_charge_power_below_6a' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_enforce_solar_min_charge_power ON public.solar_charging_config;
CREATE TRIGGER trg_enforce_solar_min_charge_power BEFORE INSERT OR UPDATE ON public.solar_charging_config
  FOR EACH ROW EXECUTE FUNCTION public.enforce_solar_min_charge_power();
