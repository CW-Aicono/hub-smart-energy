-- v1.61.1: latest_meter_cumulative liest je Zähler nur noch den neuesten Zählerstand.
-- Vorher: DISTINCT ON über alle Zählerstände der angefragten Zähler (Sortierung von
-- mehreren hunderttausend Zeilen, Statement-Timeouts). Jetzt: erst die Zähler des
-- eigenen Tenants ermitteln, dann je Zähler ein Rückwärts-Indexscan mit LIMIT 1 über
-- meter_cumulative_readings_meter_reading_idx (meter_id, reading_at).
-- Rückgabefelder, SECURITY DEFINER, search_path, Tenant-Prüfung und Rechte unverändert.
-- Wiederholbar (CREATE OR REPLACE, GRANT).
CREATE OR REPLACE FUNCTION public.latest_meter_cumulative(_meter_ids uuid[])
RETURNS TABLE(meter_id uuid, kwh_total double precision, reading_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT m.id, latest.kwh_total, latest.reading_at
  FROM public.meters m
  CROSS JOIN LATERAL (
    SELECT r.kwh_total, r.reading_at
    FROM public.meter_cumulative_readings r
    WHERE r.meter_id = m.id
    ORDER BY r.reading_at DESC
    LIMIT 1
  ) latest
  WHERE m.id = ANY(_meter_ids)
    AND m.tenant_id = public.get_user_tenant_id()
  ORDER BY m.id;
$$;
GRANT EXECUTE ON FUNCTION public.latest_meter_cumulative(uuid[]) TO authenticated;