-- lovable-cron-fallback-reviewed: bounded one-off backfill queue; job is scheduled only when a move starts and unschedules itself after drain
-- v1.66.4: Messwerte einer markierten OCPP-Quelle vorab in kleinen, geprüften und wiederaufnehmbaren Teilschritten
-- zur Modbus-Station umziehen. Jeder Schritt ist eine eigene Transaktion mit Fingerabdruck-Vergleich vorher/nachher.
-- Die Migration verschiebt selbst nichts und legt keinen Zeitplan an; das tut erst charge_point_sample_move_start.

CREATE TABLE IF NOT EXISTS public.charge_point_sample_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  source_charge_point_id uuid NOT NULL REFERENCES public.charge_points(id) ON DELETE CASCADE,
  target_charge_point_id uuid NOT NULL REFERENCES public.charge_points(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'paused', 'completed', 'reverted')),
  direction text NOT NULL DEFAULT 'forward' CHECK (direction IN ('forward', 'back')),
  pause_reason text,
  expected_total bigint NOT NULL,
  moved_total bigint NOT NULL DEFAULT 0,
  target_before bigint NOT NULL DEFAULT 0,
  sample_first_at timestamptz,
  sample_last_at timestamptz,
  batch_size integer NOT NULL DEFAULT 1000 CHECK (batch_size BETWEEN 100 AND 5000),
  step_count integer NOT NULL DEFAULT 0,
  db_size_start bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS charge_point_sample_moves_open_source
  ON public.charge_point_sample_moves (source_charge_point_id) WHERE status IN ('running', 'paused');

CREATE TABLE IF NOT EXISTS public.charge_point_sample_move_steps (
  id bigserial PRIMARY KEY,
  move_id uuid NOT NULL REFERENCES public.charge_point_sample_moves(id) ON DELETE CASCADE,
  step_no integer NOT NULL,
  direction text NOT NULL,
  rows_moved integer NOT NULL DEFAULT 0,
  value_sum numeric,
  fingerprint text,
  first_sampled_at timestamptz,
  last_sampled_at timestamptz,
  moved_total_after bigint NOT NULL,
  source_remaining_checked bigint,
  duration_ms integer NOT NULL DEFAULT 0,
  ok boolean NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (move_id, step_no)
);

ALTER TABLE public.charge_point_sample_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.charge_point_sample_move_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.charge_point_sample_moves FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.charge_point_sample_move_steps FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE public.charge_point_sample_moves IS 'Umzug von OCPP-Messwerten in Teilschritten; nur über die Funktionen charge_point_sample_move_* (kein direkter Zugriff).';
COMMENT ON TABLE public.charge_point_sample_move_steps IS 'Protokoll je Teilschritt des Messwert-Umzugs (Anzahl, Summe, Fingerabdruck, Dauer).';

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_cron(p_enable boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF to_regclass('cron.job') IS NULL THEN RETURN; END IF;
  IF p_enable THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'charge-point-sample-move') THEN
      PERFORM cron.schedule('charge-point-sample-move', '* * * * *', 'SELECT public.charge_point_sample_move_tick()');
    END IF;
  ELSE
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'charge-point-sample-move';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_step(p_move_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public SET statement_timeout = '50s' SET lock_timeout = '5s' AS $$
DECLARE
  m public.charge_point_sample_moves%ROWTYPE;
  s public.charge_points%ROWTYPE;
  v_back boolean;
  v_from uuid;
  v_to uuid;
  v_ids uuid[];
  v_n bigint := 0;
  v_cnt bigint;
  v_fp_before text;
  v_fp_after text;
  v_sum numeric;
  v_first timestamptz;
  v_last timestamptz;
  v_started timestamptz := clock_timestamp();
  v_ms integer;
  v_batch integer;
  v_moved bigint;
  v_err text;
  v_pause text;
  v_checked bigint;
BEGIN
  SELECT * INTO m FROM public.charge_point_sample_moves WHERE id = p_move_id FOR UPDATE SKIP LOCKED;
  IF m.id IS NULL OR m.status <> 'running' THEN
    RETURN jsonb_build_object('status', COALESCE(m.status, 'busy_or_missing'), 'rows', 0);
  END IF;
  v_back := m.direction = 'back';
  v_from := CASE WHEN v_back THEN m.target_charge_point_id ELSE m.source_charge_point_id END;
  v_to := CASE WHEN v_back THEN m.source_charge_point_id ELSE m.target_charge_point_id END;
  SELECT * INTO s FROM public.charge_points WHERE id = m.source_charge_point_id;

  -- Schutzprüfungen vor jedem Schritt
  IF s.id IS NULL OR s.status = 'archived' THEN
    v_pause := 'source_changed';
  ELSIF NOT v_back AND s.controlled_by_charge_point_id IS DISTINCT FROM m.target_charge_point_id THEN
    v_pause := 'source_changed';
  ELSIF NOT v_back AND EXISTS (SELECT 1 FROM public.ocpp_meter_samples
      WHERE charge_point_id = m.source_charge_point_id AND sampled_at > m.sample_last_at) THEN
    v_pause := 'new_samples_at_source';
  ELSIF m.db_size_start > 0 AND pg_database_size(current_database()) - m.db_size_start > 1073741824 THEN
    v_pause := 'db_growth';
  END IF;
  IF v_pause IS NOT NULL THEN
    UPDATE public.charge_point_sample_moves SET status = 'paused', pause_reason = v_pause, updated_at = now() WHERE id = m.id;
    RETURN jsonb_build_object('status', 'paused', 'reason', v_pause, 'rows', 0);
  END IF;

  IF v_back THEN
    SELECT array_agg(id) INTO v_ids FROM (SELECT id FROM public.ocpp_meter_samples
      WHERE charge_point_id = v_from AND sampled_at BETWEEN m.sample_first_at AND m.sample_last_at
      ORDER BY sampled_at DESC LIMIT m.batch_size) q;
  ELSE
    SELECT array_agg(id) INTO v_ids FROM (SELECT id FROM public.ocpp_meter_samples
      WHERE charge_point_id = v_from ORDER BY sampled_at ASC LIMIT m.batch_size) q;
  END IF;

  -- Nichts mehr zu tun: Abschlussprüfung mit exakter Zählung
  IF v_ids IS NULL THEN
    IF v_back THEN
      SELECT count(*) INTO v_cnt FROM public.ocpp_meter_samples WHERE charge_point_id = m.source_charge_point_id;
      IF m.moved_total = 0 AND v_cnt = m.expected_total THEN
        UPDATE public.charge_point_sample_moves SET status = 'reverted', pause_reason = NULL, finished_at = now(), updated_at = now() WHERE id = m.id;
        INSERT INTO public.audit_logs (tenant_id, action, entity_type, entity_id, entity_label, metadata)
        VALUES (m.tenant_id, 'charge_point.sample_move_reverted', 'charge_point', m.target_charge_point_id, s.name,
          jsonb_build_object('move_id', m.id, 'source_id', m.source_charge_point_id, 'expected_total', m.expected_total, 'steps', m.step_count));
        RETURN jsonb_build_object('status', 'reverted', 'rows', 0);
      END IF;
    ELSE
      SELECT count(*) INTO v_cnt FROM public.ocpp_meter_samples
        WHERE charge_point_id = m.target_charge_point_id AND sampled_at BETWEEN m.sample_first_at AND m.sample_last_at;
      IF m.moved_total = m.expected_total AND v_cnt = m.expected_total THEN
        UPDATE public.charge_point_sample_moves SET status = 'completed', pause_reason = NULL, finished_at = now(), updated_at = now() WHERE id = m.id;
        INSERT INTO public.audit_logs (tenant_id, action, entity_type, entity_id, entity_label, metadata)
        VALUES (m.tenant_id, 'charge_point.sample_move_completed', 'charge_point', m.target_charge_point_id, s.name,
          jsonb_build_object('move_id', m.id, 'source_id', m.source_charge_point_id, 'expected_total', m.expected_total,
            'moved_total', m.moved_total, 'steps', m.step_count));
        RETURN jsonb_build_object('status', 'completed', 'rows', 0);
      END IF;
    END IF;
    UPDATE public.charge_point_sample_moves SET status = 'paused', pause_reason = 'final_count_mismatch', updated_at = now() WHERE id = m.id;
    RETURN jsonb_build_object('status', 'paused', 'reason', 'final_count_mismatch', 'rows', 0, 'counted', v_cnt);
  END IF;

  -- Der Schritt selbst: bei jeder Abweichung wird nur dieser Schritt zurückgenommen
  BEGIN
    SELECT count(*), md5(string_agg(id::text || ':' || value::text || ':' || sampled_at::text, ',' ORDER BY id)),
           sum(value::numeric), min(sampled_at), max(sampled_at)
      INTO v_cnt, v_fp_before, v_sum, v_first, v_last
      FROM public.ocpp_meter_samples WHERE id = ANY(v_ids) AND charge_point_id = v_from;
    UPDATE public.ocpp_meter_samples SET charge_point_id = v_to WHERE id = ANY(v_ids) AND charge_point_id = v_from;
    GET DIAGNOSTICS v_n = ROW_COUNT;
    IF v_n <> cardinality(v_ids) OR v_cnt <> v_n THEN
      RAISE EXCEPTION 'row_count_mismatch (% of %)', v_n, cardinality(v_ids);
    END IF;
    SELECT count(*), md5(string_agg(id::text || ':' || value::text || ':' || sampled_at::text, ',' ORDER BY id))
      INTO v_cnt, v_fp_after
      FROM public.ocpp_meter_samples WHERE id = ANY(v_ids) AND charge_point_id = v_to;
    IF v_cnt <> v_n OR v_fp_after IS DISTINCT FROM v_fp_before THEN
      RAISE EXCEPTION 'fingerprint_mismatch';
    END IF;
    IF EXISTS (SELECT 1 FROM public.ocpp_meter_samples WHERE id = ANY(v_ids) AND charge_point_id = v_from) THEN
      RAISE EXCEPTION 'rows_left_behind';
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_err := SQLERRM;
  END;

  v_ms := (extract(epoch FROM clock_timestamp() - v_started) * 1000)::integer;
  IF v_err IS NOT NULL THEN
    UPDATE public.charge_point_sample_moves SET status = 'paused', pause_reason = 'step_failed: ' || v_err,
      step_count = step_count + 1, updated_at = now() WHERE id = m.id;
    INSERT INTO public.charge_point_sample_move_steps (move_id, step_no, direction, rows_moved, moved_total_after, duration_ms, ok, note)
    VALUES (m.id, m.step_count + 1, m.direction, 0, m.moved_total, v_ms, false, v_err);
    RETURN jsonb_build_object('status', 'paused', 'reason', v_err, 'rows', 0);
  END IF;

  v_moved := m.moved_total + CASE WHEN v_back THEN -v_n ELSE v_n END;
  v_batch := CASE WHEN v_ms > 20000 THEN greatest(500, m.batch_size / 2)
                  WHEN v_ms < 8000 THEN least(5000, m.batch_size * 2)
                  ELSE m.batch_size END;

  -- Exakte Gegenzählung am alten Eintrag: beim ersten Schritt und danach alle 25 Schritte
  IF m.step_count = 0 OR (m.step_count + 1) % 25 = 0 THEN
    SELECT count(*) INTO v_checked FROM public.ocpp_meter_samples WHERE charge_point_id = m.source_charge_point_id;
    IF v_checked <> m.expected_total - v_moved THEN
      v_pause := 'invariant_mismatch';
    END IF;
  END IF;

  UPDATE public.charge_point_sample_moves SET moved_total = v_moved, step_count = step_count + 1, batch_size = v_batch,
    status = CASE WHEN v_pause IS NULL THEN status ELSE 'paused' END, pause_reason = v_pause, updated_at = now()
  WHERE id = m.id;
  INSERT INTO public.charge_point_sample_move_steps (move_id, step_no, direction, rows_moved, value_sum, fingerprint,
    first_sampled_at, last_sampled_at, moved_total_after, source_remaining_checked, duration_ms, ok, note)
  VALUES (m.id, m.step_count + 1, m.direction, v_n, v_sum, v_fp_after, v_first, v_last, v_moved, v_checked, v_ms, true, v_pause);
  RETURN jsonb_build_object('status', CASE WHEN v_pause IS NULL THEN 'running' ELSE 'paused' END, 'reason', v_pause,
    'rows', v_n, 'moved_total', v_moved, 'duration_ms', v_ms, 'next_batch', v_batch);
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_tick()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET statement_timeout = '55s' AS $$
DECLARE v_id uuid; v_result jsonb;
BEGIN
  SELECT id INTO v_id FROM public.charge_point_sample_moves WHERE status = 'running' ORDER BY created_at LIMIT 1;
  IF v_id IS NULL THEN
    PERFORM public.charge_point_sample_move_cron(false);
    RETURN jsonb_build_object('status', 'idle');
  END IF;
  v_result := public.charge_point_sample_move_step(v_id);
  IF NOT EXISTS (SELECT 1 FROM public.charge_point_sample_moves WHERE status = 'running') THEN
    PERFORM public.charge_point_sample_move_cron(false);
  END IF;
  RETURN v_result;
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_start(p_source_id uuid, p_target_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET statement_timeout = '50s' AS $$
DECLARE
  s public.charge_points%ROWTYPE;
  t public.charge_points%ROWTYPE;
  v_total bigint; v_first timestamptz; v_last timestamptz; v_target bigint; v_id uuid;
BEGIN
  SELECT * INTO s FROM public.charge_points WHERE id = p_source_id;
  SELECT * INTO t FROM public.charge_points WHERE id = p_target_id;
  IF s.id IS NULL OR t.id IS NULL OR s.tenant_id <> t.tenant_id THEN RAISE EXCEPTION 'sample_move_not_found' USING ERRCODE = '22023'; END IF;
  IF s.status = 'archived' OR s.data_source = 'loxone' OR t.data_source <> 'loxone'
     OR s.controlled_by_charge_point_id IS DISTINCT FROM t.id THEN
    RAISE EXCEPTION 'sample_move_source_not_marked' USING ERRCODE = '22023';
  END IF;
  SELECT count(*), min(sampled_at), max(sampled_at) INTO v_total, v_first, v_last
    FROM public.ocpp_meter_samples WHERE charge_point_id = s.id;
  IF v_total = 0 THEN RAISE EXCEPTION 'sample_move_nothing_to_move' USING ERRCODE = '22023'; END IF;
  -- Am Ziel dürfen im selben Zeitraum keine eigenen Messwerte liegen, sonst wäre ein Zurücknehmen nicht eindeutig
  IF EXISTS (SELECT 1 FROM public.ocpp_meter_samples WHERE charge_point_id = t.id AND sampled_at BETWEEN v_first AND v_last) THEN
    RAISE EXCEPTION 'sample_move_overlap' USING ERRCODE = '22023';
  END IF;
  SELECT count(*) INTO v_target FROM public.ocpp_meter_samples WHERE charge_point_id = t.id;
  INSERT INTO public.charge_point_sample_moves (tenant_id, source_charge_point_id, target_charge_point_id, expected_total,
    target_before, sample_first_at, sample_last_at, db_size_start)
  VALUES (s.tenant_id, s.id, t.id, v_total, v_target, v_first, v_last, pg_database_size(current_database()))
  RETURNING id INTO v_id;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, metadata)
  VALUES (auth.uid(), t.tenant_id, 'charge_point.sample_move_started', 'charge_point', t.id, t.name,
    jsonb_build_object('move_id', v_id, 'source_id', s.id, 'source_name', s.name, 'expected_total', v_total,
      'sample_first_at', v_first, 'sample_last_at', v_last));
  PERFORM public.charge_point_sample_move_cron(true);
  RETURN jsonb_build_object('move_id', v_id, 'expected_total', v_total, 'target_before', v_target,
    'sample_first_at', v_first, 'sample_last_at', v_last);
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_sample_move_control(p_move_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET lock_timeout = '10s' AS $$
DECLARE m public.charge_point_sample_moves%ROWTYPE;
BEGIN
  SELECT * INTO m FROM public.charge_point_sample_moves WHERE id = p_move_id FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'sample_move_not_found' USING ERRCODE = '22023'; END IF;
  IF p_action = 'pause' AND m.status = 'running' THEN
    UPDATE public.charge_point_sample_moves SET status = 'paused', pause_reason = 'manual', updated_at = now() WHERE id = m.id;
  ELSIF p_action = 'resume' AND m.status = 'paused' THEN
    UPDATE public.charge_point_sample_moves SET status = 'running', pause_reason = NULL, updated_at = now() WHERE id = m.id;
    PERFORM public.charge_point_sample_move_cron(true);
  ELSIF p_action = 'revert' AND m.status IN ('running', 'paused', 'completed')
        AND EXISTS (SELECT 1 FROM public.charge_points WHERE id = m.source_charge_point_id AND status <> 'archived')
        AND NOT EXISTS (SELECT 1 FROM public.charge_point_sample_moves o
          WHERE o.source_charge_point_id = m.source_charge_point_id AND o.id <> m.id AND o.status IN ('running', 'paused')) THEN
    UPDATE public.charge_point_sample_moves SET status = 'running', direction = 'back', pause_reason = NULL,
      finished_at = NULL, updated_at = now() WHERE id = m.id;
    PERFORM public.charge_point_sample_move_cron(true);
  ELSE
    RAISE EXCEPTION 'sample_move_action_not_allowed' USING ERRCODE = '22023';
  END IF;
  RETURN (SELECT to_jsonb(x) FROM public.charge_point_sample_moves x WHERE x.id = m.id);
END $$;

-- Anzeige in der Anwendung (nur lesen, nur für Admins des Tenants)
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
        WHERE st.move_id = m.id AND st.ok ORDER BY st.step_no DESC LIMIT 10) d))
    FROM public.charge_point_sample_moves m
    WHERE m.tenant_id = v_tenant AND (m.source_charge_point_id = p_charge_point_id OR m.target_charge_point_id = p_charge_point_id)
    ORDER BY m.created_at DESC LIMIT 1
  );
END $$;

-- Solange ein Umzug offen ist, darf die Quelle nicht archiviert (zusammengeführt) werden
CREATE OR REPLACE FUNCTION public.charge_points_block_archive_during_sample_move()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'archived' AND OLD.status IS DISTINCT FROM 'archived'
     AND EXISTS (SELECT 1 FROM public.charge_point_sample_moves
       WHERE source_charge_point_id = NEW.id AND status IN ('running', 'paused')) THEN
    RAISE EXCEPTION 'merge_sample_move_open' USING ERRCODE = '22023';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS charge_points_block_archive_during_sample_move ON public.charge_points;
CREATE TRIGGER charge_points_block_archive_during_sample_move
  BEFORE UPDATE OF status ON public.charge_points
  FOR EACH ROW EXECUTE FUNCTION public.charge_points_block_archive_during_sample_move();

-- Abschlussbericht: vorab verschobene Messwerte mit ausweisen
CREATE OR REPLACE FUNCTION public.charge_point_merge_reports(p_charge_point_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.charge_points WHERE id = p_charge_point_id;
  IF v_tenant IS NULL OR NOT public.can_admin_charge_point(v_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', a.id, 'created_at', a.created_at,
      'actor_email', COALESCE(a.actor_email, (SELECT p.email FROM public.profiles p WHERE p.user_id = a.actor_user_id LIMIT 1)),
      'source_name', a.before->>'source_name', 'source_ocpp_id', a.before->>'source_ocpp_id',
      'target_name', a.after->>'target_name', 'counts', a.metadata->'counts', 'report', a.metadata->'report',
      'sample_move', (SELECT jsonb_build_object(
          'expected_total', m.expected_total, 'moved_total', m.moved_total, 'steps', m.step_count,
          'failed_steps', (SELECT count(*) FROM public.charge_point_sample_move_steps st WHERE st.move_id = m.id AND NOT st.ok),
          'started_at', m.created_at, 'finished_at', m.finished_at,
          'sample_first_at', m.sample_first_at, 'sample_last_at', m.sample_last_at)
        FROM public.charge_point_sample_moves m
        WHERE m.source_charge_point_id::text = a.before->>'source_id' AND m.status = 'completed'
        ORDER BY m.finished_at DESC LIMIT 1)
    ) ORDER BY a.created_at DESC), '[]'::jsonb)
    FROM public.audit_logs a
    WHERE a.action = 'charge_point.merged_into_station' AND a.entity_type = 'charge_point'
      AND a.entity_id = p_charge_point_id AND a.tenant_id = v_tenant
  );
END $$;

REVOKE ALL ON FUNCTION public.charge_point_sample_move_cron(boolean) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_step(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_tick() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_start(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_control(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.charge_points_block_archive_during_sample_move() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_step(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_tick() TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_start(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_control(uuid, text) TO service_role;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_status(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.charge_point_merge_reports(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_merge_reports(uuid) TO authenticated, service_role;