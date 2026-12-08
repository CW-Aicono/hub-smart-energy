ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS charging_type text;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.charge_points'::regclass AND conname = 'charge_points_charging_type_check') THEN
    ALTER TABLE public.charge_points ADD CONSTRAINT charge_points_charging_type_check CHECK (charging_type IN ('AC', 'DC'));
  END IF;
END $$;
COMMENT ON COLUMN public.charge_points.charging_type IS 'Explicit AC/DC choice when provisioning a Modbus wallbox; NULL preserves legacy stations.';
NOTIFY pgrst, 'reload schema';