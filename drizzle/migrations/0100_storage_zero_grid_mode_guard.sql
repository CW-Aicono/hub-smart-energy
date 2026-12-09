CREATE OR REPLACE FUNCTION public.energy_storages_lock_grid_discharge()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.allow_grid_discharge := false;
  IF NEW.control_mode IS NULL OR NEW.control_mode NOT IN ('monitor_only','pv_surplus','zero_grid') THEN
    NEW.control_mode := 'monitor_only';
  END IF;
  IF NEW.min_setpoint_kw IS NULL OR NEW.min_setpoint_kw < 0 THEN
    NEW.min_setpoint_kw := 5;
  END IF;
  RETURN NEW;
END $$;

NOTIFY pgrst, 'reload schema';