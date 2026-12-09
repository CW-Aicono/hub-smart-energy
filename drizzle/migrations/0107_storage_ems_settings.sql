ALTER TABLE public.locations ADD COLUMN IF NOT EXISTS grid_fuse_a numeric;

ALTER TABLE public.energy_storages
  ADD COLUMN IF NOT EXISTS has_battery boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS ems_charge_plan jsonb NOT NULL DEFAULT '{"enabled": false, "windows": [], "power_mode": "fixed", "power_kw": null, "target_soc_pct": 100}'::jsonb,
  ADD COLUMN IF NOT EXISTS ems_pv_surplus boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ems_priority text NOT NULL DEFAULT 'storage',
  ADD COLUMN IF NOT EXISTS station_limit_a numeric,
  ADD COLUMN IF NOT EXISTS ems_margin_kw numeric NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS ems_lock_until timestamptz,
  ADD COLUMN IF NOT EXISTS ems_vehicle_charging boolean,
  ADD COLUMN IF NOT EXISTS ems_last_mode text;

ALTER TABLE public.storage_control_log
  ADD COLUMN IF NOT EXISTS mode text,
  ADD COLUMN IF NOT EXISTS vehicle_charging boolean,
  ADD COLUMN IF NOT EXISTS station_grid_kw numeric,
  ADD COLUMN IF NOT EXISTS cap_kw numeric;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'locations_grid_fuse_a_positive') THEN
    ALTER TABLE public.locations ADD CONSTRAINT locations_grid_fuse_a_positive CHECK (grid_fuse_a IS NULL OR (grid_fuse_a > 0 AND grid_fuse_a <= 10000));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_ems_priority_check') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_ems_priority_check CHECK (ems_priority IN ('storage', 'vehicle'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_ems_limits_check') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_ems_limits_check
      CHECK ((station_limit_a IS NULL OR (station_limit_a > 0 AND station_limit_a <= 10000)) AND ems_margin_kw >= 0);
  END IF;
  -- Ladeplan und PV-Überschussladen schließen sich aus.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'energy_storages_ems_plan_pv_exclusive') THEN
    ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_ems_plan_pv_exclusive
      CHECK (NOT (ems_pv_surplus AND COALESCE((ems_charge_plan ->> 'enabled')::boolean, false)));
  END IF;
END $$;