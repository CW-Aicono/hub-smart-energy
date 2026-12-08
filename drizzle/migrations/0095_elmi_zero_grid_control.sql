-- v1.46.0: ELMI AiO 360 zero-grid control via Loxone Miniserver (repeat-safe)
ALTER TABLE public.energy_storages
  ADD COLUMN IF NOT EXISTS zero_ref_meter_id uuid REFERENCES public.meters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS zero_schedule_mode text NOT NULL DEFAULT 'always',
  ADD COLUMN IF NOT EXISTS zero_window_start time NOT NULL DEFAULT '22:00',
  ADD COLUMN IF NOT EXISTS zero_window_end time NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS zero_buffer_kw numeric NOT NULL DEFAULT 0.5,
  ADD COLUMN IF NOT EXISTS min_soc_pct numeric NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS heartbeat_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS heartbeat_control_uuid text,
  ADD COLUMN IF NOT EXISTS heartbeat_last_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS heartbeat_last_error text,
  ADD COLUMN IF NOT EXISTS register_bindings jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS zero_last_state text;

ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_zero_schedule_mode_check;
ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_zero_schedule_mode_check
  CHECK (zero_schedule_mode IN ('always', 'window'));

ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_zero_limits_check;
ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_zero_limits_check
  CHECK (zero_buffer_kw >= 0 AND min_soc_pct >= 0 AND min_soc_pct <= 100);

NOTIFY pgrst, 'reload schema';