-- v1.66.2: Begrenzte Ausnahme nur für die manuelle Admin-Zusammenführung mit großer Messwert-Historie.
-- Die globalen und rollenbezogenen Zeitlimits (authenticated = 8 s) bleiben unverändert.
ALTER FUNCTION public.charge_point_merge_sample_count(uuid, uuid) SET statement_timeout = '30s';
ALTER FUNCTION public.charge_point_merge_meter_stats(uuid, uuid) SET statement_timeout = '30s';
ALTER FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) SET statement_timeout = '2min';
ALTER FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) SET lock_timeout = '10s';