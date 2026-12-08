-- v1.49.0: storage setpoint factor + heartbeat mode (repeat-safe)
DO $mig$
DECLARE v_new boolean;
BEGIN
  SELECT NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='energy_storages' AND column_name='setpoint_send_factor') INTO v_new;
  ALTER TABLE public.energy_storages
    ADD COLUMN IF NOT EXISTS setpoint_send_factor numeric NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS heartbeat_mode text NOT NULL DEFAULT 'pulse';
  IF v_new THEN
    -- ELMI AiO: register 1200 expects 0.1 W units, so 1 kW = 10000
    UPDATE public.energy_storages SET setpoint_send_factor = 10000
     WHERE heartbeat_control_uuid IS NOT NULL OR control_mode = 'zero_grid';
  END IF;
END $mig$;

ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_setpoint_send_factor_check;
ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_setpoint_send_factor_check
  CHECK (setpoint_send_factor > 0 AND setpoint_send_factor <= 1000000);
ALTER TABLE public.energy_storages DROP CONSTRAINT IF EXISTS energy_storages_heartbeat_mode_check;
ALTER TABLE public.energy_storages ADD CONSTRAINT energy_storages_heartbeat_mode_check
  CHECK (heartbeat_mode IN ('pulse', 'counter', 'enable'));

COMMENT ON COLUMN public.energy_storages.setpoint_send_factor IS 'Value sent to the Miniserver per 1 kW setpoint (ELMI AiO register 1200: 10000)';
COMMENT ON COLUMN public.energy_storages.heartbeat_mode IS 'pulse/counter: AICONO sends every 10 s; enable: AICONO sends 1/0, Miniserver generates the pulse';

NOTIFY pgrst, 'reload schema';