-- v1.69.1: Modbus-Ladevorgänge mit falsch skalierter Leistung als ungültig kennzeichnen (nicht löschen, mit Audit)
-- und abgebrochene Anstöße des Messwert-Umzugs in der Anzeige ausweisen. Wiederholbar.

ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS invalid_reason text;
ALTER TABLE public.charging_sessions ADD COLUMN IF NOT EXISTS invalidated_at timestamptz;
COMMENT ON COLUMN public.charging_sessions.invalid_reason IS 'Nur source = modbus: implausible_power = Leistung lag über der Nennleistung der Station (falsche Skalierung); Energie und Spitze sind nicht verwertbar, Ursprungswerte in modbus_state.invalid_original';
ALTER TABLE public.charging_sessions DROP CONSTRAINT IF EXISTS charging_sessions_invalid_reason_check;
ALTER TABLE public.charging_sessions ADD CONSTRAINT charging_sessions_invalid_reason_check
  CHECK (invalid_reason IS NULL OR (COALESCE(source, 'ocpp') = 'modbus' AND invalid_reason IN ('implausible_power')));

-- Beendete Modbus-Ladevorgänge, deren Spitzenleistung über der Nennleistung der Station (+20 %) liegt:
-- ohne feste IDs, damit dieselbe Migration in Staging und Live gilt und dort nichts tut, wo es keinen Fall gibt.
WITH hit AS (
  UPDATE public.charging_sessions cs
  SET invalid_reason = 'implausible_power', invalidated_at = now(), energy_kwh = 0, peak_power_kw = NULL,
      modbus_state = COALESCE(cs.modbus_state, '{}'::jsonb) || jsonb_build_object('invalid_original',
        jsonb_build_object('energy_kwh', cs.energy_kwh, 'peak_power_kw', cs.peak_power_kw, 'energy_source', cs.energy_source,
          'max_power_kw', cp.max_power_kw))
  FROM public.charge_points cp
  WHERE cp.id = cs.charge_point_id AND cs.source = 'modbus' AND cs.status = 'completed' AND cs.invalid_reason IS NULL
    AND cs.peak_power_kw > COALESCE(NULLIF(cp.max_power_kw, 0), 1000) * 1.2
  RETURNING cs.id, cs.tenant_id, cs.connector_id, cs.start_time, cs.stop_time, cp.name AS cp_name,
    cs.modbus_state -> 'invalid_original' AS original
)
INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
SELECT NULL, h.tenant_id, 'charging_session.marked_invalid', 'charging_session', h.id, h.cp_name,
  h.original, jsonb_build_object('energy_kwh', 0, 'peak_power_kw', NULL, 'invalid_reason', 'implausible_power'),
  jsonb_build_object('migration', '0129', 'reason', 'Leistung über der Nennleistung der Station (falsche Skalierung der Register 1306/1356)',
    'connector_id', h.connector_id, 'start_time', h.start_time, 'stop_time', h.stop_time)
FROM hit h;

-- Abgebrochene Anstöße des Umzugs (Zeitlimit o. Ä.) aus dem Protokoll des Zeitplans; nur Anzahl, Zeitpunkt und Art
CREATE OR REPLACE FUNCTION public.charge_point_sample_move_aborts(p_from timestamptz, p_to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v jsonb;
BEGIN
  IF to_regclass('cron.job_run_details') IS NULL THEN
    RETURN jsonb_build_object('available', false, 'count', 0, 'last_at', NULL, 'last_reason', NULL);
  END IF;
  EXECUTE $q$
    SELECT jsonb_build_object('available', true, 'count', count(*), 'last_at', max(COALESCE(end_time, start_time)),
      'last_reason', (array_agg(CASE WHEN return_message ILIKE '%statement timeout%' THEN 'timeout'
                                     WHEN return_message ILIKE '%lock timeout%' THEN 'lock' ELSE 'error' END
                                ORDER BY start_time DESC))[1])
    FROM cron.job_run_details
    WHERE command = 'SELECT public.charge_point_sample_move_tick()' AND status = 'failed'
      AND start_time >= $1 AND start_time <= COALESCE($2, now())
  $q$ INTO v USING p_from, p_to;
  RETURN v;
EXCEPTION WHEN insufficient_privilege OR undefined_column THEN
  RETURN jsonb_build_object('available', false, 'count', 0, 'last_at', NULL, 'last_reason', NULL);
END $$;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_aborts(timestamptz, timestamptz) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_status(p_charge_point_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.charge_points WHERE id = p_charge_point_id;
  IF v_tenant IS NULL OR NOT public.can_admin_charge_point(v_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'id', m.id, 'status', m.status, 'direction', m.direction, 'pause_reason', m.pause_reason,
      'expected_total', m.expected_total, 'moved_total', m.moved_total, 'batch_size', m.batch_size,
      'step_count', m.step_count, 'created_at', m.created_at, 'updated_at', m.updated_at, 'finished_at', m.finished_at,
      'failed_steps', (SELECT count(*) FROM public.charge_point_sample_move_steps st WHERE st.move_id = m.id AND NOT st.ok),
      'avg_duration_ms', (SELECT round(avg(duration_ms)) FROM (SELECT duration_ms FROM public.charge_point_sample_move_steps st
        WHERE st.move_id = m.id AND st.ok ORDER BY st.step_no DESC LIMIT 10) d),
      'aborts', public.charge_point_sample_move_aborts(m.created_at, m.finished_at))
    FROM public.charge_point_sample_moves m
    WHERE m.tenant_id = v_tenant AND (m.source_charge_point_id = p_charge_point_id OR m.target_charge_point_id = p_charge_point_id)
    ORDER BY m.created_at DESC LIMIT 1
  );
END $$;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_status(uuid) TO authenticated, service_role;