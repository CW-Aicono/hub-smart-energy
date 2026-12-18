ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS inverter_source text;
ALTER TABLE public.storage_control_log ADD COLUMN IF NOT EXISTS inverter_at timestamptz;
COMMENT ON COLUMN public.storage_control_log.inverter_source IS 'Origin of the register 1024 value: miniserver_snapshot:<sensor uuid>.';
COMMENT ON COLUMN public.storage_control_log.inverter_at IS 'Fetch time of the Miniserver snapshot that delivered register 1024.';