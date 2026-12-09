ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS loxone_online boolean;
ALTER TABLE public.charge_points ADD COLUMN IF NOT EXISTS loxone_online_checked_at timestamptz;
COMMENT ON COLUMN public.charge_points.loxone_online IS 'Nur data_source = loxone: Station laut Heartbeat-Rueckmeldung bzw. Miniserver-Stand online (vom Miniserver-Abruf gesetzt).';
COMMENT ON COLUMN public.charge_points.loxone_online_checked_at IS 'Nur data_source = loxone: Zeitpunkt der letzten Online-Bewertung.';

CREATE OR REPLACE FUNCTION public.snapshot_charge_point_uptime()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_inserted integer;
BEGIN
  INSERT INTO public.charge_point_uptime_snapshots (charge_point_id, is_online)
  SELECT
    cp.id,
    CASE WHEN cp.data_source = 'loxone' THEN
      COALESCE(cp.loxone_online, false)
        AND cp.loxone_online_checked_at > now() - interval '10 minutes'
    ELSE
      COALESCE(cp.ws_connected, false)
        OR (cp.last_heartbeat IS NOT NULL AND cp.last_heartbeat > now() - interval '5 minutes')
    END
  FROM public.charge_points cp
  WHERE (cp.data_source = 'loxone' AND cp.loxone_online_checked_at IS NOT NULL)
     OR (cp.data_source IS DISTINCT FROM 'loxone'
         AND (cp.last_heartbeat IS NOT NULL OR cp.ws_connected_since IS NOT NULL));

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$function$;

UPDATE public.energy_storages
SET register_bindings = register_bindings
  - 'stack_current_a' - 'inverter_error' - 'battery_error' - 'stop_charging'
  - 'stop_discharging' - 'nominal_power_w' - 'energy_import_wh' - 'energy_export_wh'
WHERE register_bindings ?| array['stack_current_a','inverter_error','battery_error','stop_charging','stop_discharging','nominal_power_w','energy_import_wh','energy_export_wh'];