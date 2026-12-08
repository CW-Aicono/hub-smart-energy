ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS data_source text NOT NULL DEFAULT 'ocpp';
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS loxone_integration_id uuid;
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS loxone_bindings jsonb NOT NULL DEFAULT '{}'::jsonb;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.charge_points'::regclass AND conname = 'charge_points_data_source_check') THEN
    ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_data_source_check CHECK (data_source IN ('ocpp', 'loxone'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.charge_points'::regclass AND conname = 'charge_points_loxone_integration_id_fkey') THEN
    ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_loxone_integration_id_fkey
      FOREIGN KEY (loxone_integration_id) REFERENCES public.location_integrations(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_charge_points_loxone_integration ON public.charge_points (loxone_integration_id) WHERE loxone_integration_id IS NOT NULL;
COMMENT ON COLUMN public.charge_points.data_source IS 'Where live values come from: ocpp (default, legacy) or loxone (Miniserver sensors, no OCPP connection needed).';
COMMENT ON COLUMN public.charge_points.loxone_integration_id IS 'Loxone Miniserver (location_integrations) that talks Modbus to the station on site.';
COMMENT ON COLUMN public.charge_points.loxone_bindings IS 'Miniserver sensor ids: {"power_sensor_id": "...", "energy_sensor_id": "..."}.';
NOTIFY pgrst, 'reload schema';