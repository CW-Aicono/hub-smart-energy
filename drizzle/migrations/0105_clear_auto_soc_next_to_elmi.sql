-- Wiederholbar: nicht eingerichtete, automatisch angelegte Speicher neben einer ELMI behalten keine
-- automatisch gewählte SOC-Quelle (die Miniserver-Werte dort gehören zur Registertabelle der ELMI).
UPDATE public.energy_storages o
SET soc_sensor_uuid = NULL, current_soc_pct = NULL, soc_updated_at = NULL
WHERE o.device_template IS DISTINCT FROM 'elmi_aio'
  AND o.soc_sensor_uuid IS NOT NULL
  AND o.power_meter_id IS NULL
  AND COALESCE(o.capacity_kwh, 0) = 0
  AND EXISTS (
    SELECT 1 FROM public.energy_storages e
    WHERE e.device_template = 'elmi_aio'
      AND e.setpoint_integration_id IS NOT NULL
      AND e.tenant_id = o.tenant_id
      AND e.location_id IS NOT DISTINCT FROM o.location_id
  );