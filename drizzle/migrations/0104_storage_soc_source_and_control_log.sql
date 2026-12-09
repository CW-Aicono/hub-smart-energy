-- 1) Ursache: ein automatisch angelegter Speicher hat sich einen Registerwert einer ELMI als SOC genommen.
UPDATE public.energy_storages o
SET soc_sensor_uuid = NULL, current_soc_pct = NULL, soc_updated_at = NULL
WHERE o.device_template IS DISTINCT FROM 'elmi_aio'
  AND o.soc_sensor_uuid IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM public.energy_storages e
    CROSS JOIN LATERAL jsonb_each_text(CASE WHEN jsonb_typeof(e.register_bindings) = 'object' THEN e.register_bindings ELSE '{}'::jsonb END) b
    WHERE e.device_template = 'elmi_aio'
      AND e.tenant_id = o.tenant_id
      AND e.location_id IS NOT DISTINCT FROM o.location_id
      AND lower(b.value) = lower(o.soc_sensor_uuid)
  );

-- 2) ELMI: SOC ausschliesslich aus Register 1004 der Registertabelle; alten Wert leeren.
UPDATE public.energy_storages
SET soc_sensor_uuid = lower(nullif(register_bindings->>'soc_pct', '')),
    current_soc_pct = NULL,
    soc_updated_at = NULL
WHERE device_template = 'elmi_aio'
  AND soc_sensor_uuid IS DISTINCT FROM lower(nullif(register_bindings->>'soc_pct', ''));

-- 3) Regelverlauf
CREATE TABLE IF NOT EXISTS public.storage_control_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  storage_id uuid NOT NULL REFERENCES public.energy_storages(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  event text NOT NULL DEFAULT 'run',
  state text NOT NULL,
  ref_kw numeric,
  ref_source text,
  ref_measured_at timestamptz,
  ref_age_s integer,
  prev_setpoint_kw numeric,
  setpoint_kw numeric,
  sent_raw numeric,
  limiting text,
  max_charge_kw numeric,
  max_discharge_kw numeric,
  soc_pct numeric,
  soc_stored_pct numeric,
  soc_updated_at timestamptz,
  inverter_kw numeric,
  heartbeat_enabled boolean,
  heartbeat_ack numeric,
  diagnostics_at timestamptz,
  send_error text,
  ack_raw numeric,
  ack_at timestamptz,
  ack_state text
);

CREATE INDEX IF NOT EXISTS storage_control_log_storage_created_idx ON public.storage_control_log (storage_id, created_at DESC);
CREATE INDEX IF NOT EXISTS storage_control_log_tenant_idx ON public.storage_control_log (tenant_id);
CREATE INDEX IF NOT EXISTS storage_control_log_created_idx ON public.storage_control_log (created_at);

REVOKE ALL ON public.storage_control_log FROM PUBLIC, anon;
GRANT SELECT ON public.storage_control_log TO authenticated;
GRANT ALL ON public.storage_control_log TO service_role;

ALTER TABLE public.storage_control_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Tenant users can read storage control log" ON public.storage_control_log;
CREATE POLICY "Tenant users can read storage control log" ON public.storage_control_log
  FOR SELECT TO authenticated
  USING (
    tenant_id = public.get_user_tenant_id()
    OR public.partner_has_tenant_access(auth.uid(), tenant_id)
    OR public.has_role(auth.uid(), 'super_admin'::public.app_role)
  );

DROP POLICY IF EXISTS "Service role manages storage control log" ON public.storage_control_log;
CREATE POLICY "Service role manages storage control log" ON public.storage_control_log
  FOR ALL TO service_role USING (true) WITH CHECK (true);

-- 4) Aufbewahrung 90 Tage, einmal täglich, reine SQL-Aufgabe.
CREATE OR REPLACE FUNCTION public.cleanup_storage_control_log()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  removed integer;
BEGIN
  DELETE FROM public.storage_control_log WHERE created_at < now() - interval '90 days';
  GET DIAGNOSTICS removed = ROW_COUNT;
  RETURN removed;
END;
$fn$;

REVOKE ALL ON FUNCTION public.cleanup_storage_control_log() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_storage_control_log() TO service_role;

DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    BEGIN
      PERFORM cron.unschedule('storage-control-log-cleanup');
    EXCEPTION WHEN OTHERS THEN NULL;
    END;
    PERFORM cron.schedule('storage-control-log-cleanup', '41 3 * * *', 'SELECT public.cleanup_storage_control_log();');
  END IF;
END
$do$;