-- v1.69.2: Zusammenführen ohne Umzug der Rohmesswerte (ocpp_meter_samples). Die Messwerte bleiben am archivierten
-- alten Eintrag; ein begonnener Umzug kann endgültig beendet werden (Status stopped). Wiederholbar.

ALTER TABLE public.charge_point_sample_moves DROP CONSTRAINT IF EXISTS charge_point_sample_moves_status_check;
ALTER TABLE public.charge_point_sample_moves ADD CONSTRAINT charge_point_sample_moves_status_check
  CHECK (status IN ('running', 'paused', 'completed', 'reverted', 'stopped'));
COMMENT ON COLUMN public.charge_point_sample_moves.status IS 'stopped = endgültig beendet, der Rest bleibt an der Quelle; sperrt das Zusammenführen nicht';

-- Endgültig beenden: nur ein angehaltener Umzug, nur Admins des Tenants; nichts wird verschoben
CREATE OR REPLACE FUNCTION public.charge_point_sample_move_stop(p_move_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public SET lock_timeout = '10s' AS $$
DECLARE m public.charge_point_sample_moves%ROWTYPE;
BEGIN
  SELECT * INTO m FROM public.charge_point_sample_moves WHERE id = p_move_id FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'sample_move_not_found' USING ERRCODE = '22023'; END IF;
  IF auth.uid() IS NOT NULL AND NOT public.can_admin_charge_point(m.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF m.status = 'stopped' THEN RETURN to_jsonb(m); END IF;
  IF m.status <> 'paused' THEN RAISE EXCEPTION 'sample_move_action_not_allowed' USING ERRCODE = '22023'; END IF;
  UPDATE public.charge_point_sample_moves SET status = 'stopped', finished_at = now(), updated_at = now() WHERE id = m.id;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, metadata)
  VALUES (auth.uid(), m.tenant_id, 'charge_point.sample_move_stopped', 'charge_point', m.target_charge_point_id,
    (SELECT name FROM public.charge_points WHERE id = m.target_charge_point_id),
    jsonb_build_object('move_id', m.id, 'source_id', m.source_charge_point_id, 'expected_total', m.expected_total,
      'moved_total', m.moved_total, 'left_at_source', m.expected_total - m.moved_total));
  RETURN (SELECT to_jsonb(x) FROM public.charge_point_sample_moves x WHERE x.id = m.id);
END $$;
REVOKE ALL ON FUNCTION public.charge_point_sample_move_stop(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_point_sample_move_stop(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.merge_charge_point_into_station(p_source_id uuid, p_target_id uuid, p_preview jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public SET statement_timeout = '15min' SET lock_timeout = '10s' AS $$
DECLARE
  s public.charge_points%ROWTYPE;
  t public.charge_points%ROWTYPE;
  v_preview jsonb;
  v_counts jsonb;
  v_stats jsonb;
  v_ocpp_id text;
  v_password_marker text;
  v_has_password boolean;
  v_started timestamptz := clock_timestamp();
  v_n bigint;
  v_moved jsonb := '{}'::jsonb;
  v_session_ids uuid[];
  v_invoices_before jsonb;
  v_source_before jsonb;
  v_target_before jsonb;
  v_after jsonb;
  v_checks jsonb;
  v_failed text;
  v_report jsonb;
BEGIN
  PERFORM 1 FROM public.charge_points WHERE id IN (p_source_id, p_target_id) ORDER BY id FOR UPDATE;
  SELECT * INTO s FROM public.charge_points WHERE id = p_source_id;
  SELECT * INTO t FROM public.charge_points WHERE id = p_target_id;
  IF s.id IS NULL OR t.id IS NULL OR s.tenant_id <> t.tenant_id
     OR NOT public.can_admin_charge_point(s.tenant_id) OR NOT public.can_admin_charge_point(t.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  v_preview := public.charge_point_merge_preview(p_source_id, p_target_id);
  v_stats := public.charge_point_merge_meter_stats(p_source_id, p_target_id);
  IF p_preview IS NULL
     OR p_preview->'source'->>'id' IS DISTINCT FROM p_source_id::text
     OR p_preview->'target'->>'id' IS DISTINCT FROM p_target_id::text
     OR ((p_preview->'counts')::jsonb - ARRAY['meter_samples','cumulative_readings','power_readings','cumulative_conflicts','power_conflicts']::text[]) IS DISTINCT FROM ((v_preview->'counts')::jsonb - ARRAY['meter_samples','cumulative_readings','power_readings','cumulative_conflicts','power_conflicts']::text[])
     OR COALESCE((p_preview->'counts'->>'meter_samples')::bigint, -1) < 0
     OR (p_preview->'counts'->'cumulative_readings') IS DISTINCT FROM (v_stats->'cumulative_readings')
     OR (p_preview->'counts'->'power_readings') IS DISTINCT FROM (v_stats->'power_readings')
     OR (p_preview->'counts'->'cumulative_conflicts') IS DISTINCT FROM (v_stats->'cumulative_conflicts')
     OR (p_preview->'counts'->'power_conflicts') IS DISTINCT FROM (v_stats->'power_conflicts')
     OR p_preview->'source'->>'updated_at' IS DISTINCT FROM v_preview->'source'->>'updated_at' THEN
    RAISE EXCEPTION 'merge_preview_stale' USING ERRCODE = '22023';
  END IF;
  IF NOT COALESCE((v_preview->>'can_merge')::boolean, false)
     OR (v_stats->>'cumulative_conflicts')::int <> 0 OR (v_stats->>'power_conflicts')::int <> 0 THEN
    RAISE EXCEPTION 'merge_manual_review' USING ERRCODE = '22023';
  END IF;

  v_counts := (v_preview->'counts') || v_stats || jsonb_build_object('meter_samples', p_preview->'counts'->'meter_samples');
  v_ocpp_id := s.ocpp_id;
  v_password_marker := s.ocpp_password;
  v_has_password := (v_counts->>'source_credentials')::int > 0;

  -- Bestand vor der Zusammenführung (für den Abschlussbericht)
  SELECT COALESCE(array_agg(id), '{}'::uuid[]) INTO v_session_ids FROM public.charging_sessions WHERE charge_point_id = s.id;
  v_invoices_before := public.charge_point_merge_invoice_fingerprint(v_session_ids);
  v_source_before := jsonb_build_object(
    'id', s.id, 'name', s.name, 'ocpp_id', s.ocpp_id, 'status', s.status, 'data_source', s.data_source,
    'ocpp_link', s.ocpp_link, 'linked_meter_id', s.linked_meter_id, 'last_heartbeat', s.last_heartbeat,
    'meter_samples', (SELECT count(*) FROM public.ocpp_meter_samples WHERE charge_point_id = s.id));
  v_target_before := jsonb_build_object(
    'id', t.id, 'name', t.name, 'ocpp_id', t.ocpp_id, 'status', t.status, 'data_source', t.data_source,
    'ocpp_link', t.ocpp_link, 'linked_meter_id', t.linked_meter_id,
    'sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = t.id),
    'modbus_sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = t.id AND source = 'modbus'),
    'modbus_energy_kwh', (SELECT COALESCE(sum(energy_kwh), 0) FROM public.charging_sessions WHERE charge_point_id = t.id AND source = 'modbus'),
    'meter_samples', (SELECT count(*) FROM public.ocpp_meter_samples WHERE charge_point_id = t.id),
    'message_logs', (SELECT count(*) FROM public.ocpp_message_log WHERE charge_point_id = t.id::text),
    'cumulative_readings', (SELECT count(*) FROM public.meter_cumulative_readings WHERE meter_id = t.linked_meter_id),
    'power_readings', (SELECT count(*) FROM public.meter_power_readings_5min WHERE meter_id = t.linked_meter_id));

  PERFORM set_config('aicono.merge_charge_point', '1', true);
  PERFORM set_config('aicono.ocpp_password_marker', '1', true);

  UPDATE public.charging_sessions SET charge_point_id = t.id WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('sessions', v_n);
  UPDATE public.charging_session_meter_records SET charge_point_id = t.id WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('meter_records', v_n);
  UPDATE public.charging_access_log SET charge_point_id = t.id WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('access_logs', v_n);
  -- Rohmesswerte (ocpp_meter_samples) ziehen nicht um: Sie bleiben am archivierten Eintrag, die Anwendung liest daraus nur aktuelle Werte.
  v_moved := v_moved || jsonb_build_object('meter_samples', 0);
  UPDATE public.ocpp_message_log SET charge_point_id = t.id::text WHERE charge_point_id = s.id::text;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('message_logs', v_n);

  UPDATE public.meter_cumulative_readings SET meter_id = t.linked_meter_id, tenant_id = t.tenant_id WHERE meter_id = s.linked_meter_id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('cumulative_readings', v_n);
  UPDATE public.meter_power_readings_5min SET meter_id = t.linked_meter_id, tenant_id = t.tenant_id WHERE meter_id = s.linked_meter_id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('power_readings', v_n);
  UPDATE public.meters SET is_archived = true WHERE id = s.linked_meter_id;

  UPDATE public.charge_point_capabilities SET charge_point_id = t.id WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('capabilities', v_n);
  UPDATE public.charge_point_ocpp_credentials SET charge_point_id = t.id WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('credentials', v_n);
  UPDATE public.charge_point_connectors dst SET status = src.status, last_status_at = src.last_status_at,
    connector_type = src.connector_type, max_power_kw = src.max_power_kw, name = COALESCE(src.name, dst.name), updated_at = now()
  FROM public.charge_point_connectors src
  WHERE src.charge_point_id = s.id AND dst.charge_point_id = t.id AND dst.connector_id = src.connector_id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('connectors', v_n);

  INSERT INTO public.pending_ocpp_commands (charge_point_ocpp_id, command, payload, status)
  SELECT v_ocpp_id, 'ClearChargingProfile',
    jsonb_build_object('connectorId', connector_id, 'chargingProfilePurpose', profile_purpose), 'pending'
  FROM public.charge_point_active_profile WHERE charge_point_id = s.id;
  GET DIAGNOSTICS v_n = ROW_COUNT; v_moved := v_moved || jsonb_build_object('clear_commands', v_n);
  DELETE FROM public.charge_point_active_profile WHERE charge_point_id = s.id;

  UPDATE public.charge_points SET ocpp_id = NULL WHERE id = s.id;
  UPDATE public.charge_points SET
    ocpp_id = v_ocpp_id, connection_protocol = s.connection_protocol, auth_required = s.auth_required,
    certificate_required = s.certificate_required, certificate_type = s.certificate_type,
    supports_charging_profile = s.supports_charging_profile, supports_change_configuration = s.supports_change_configuration,
    supports_connector_lock = s.supports_connector_lock, eichrecht_enabled = s.eichrecht_enabled,
    meter_public_key = s.meter_public_key, meter_format = s.meter_format,
    firmware_version = COALESCE(s.firmware_version, firmware_version), last_heartbeat = s.last_heartbeat,
    last_ws_pong_at = s.last_ws_pong_at, ws_connected = false,
    ocpp_password = v_password_marker, ocpp_password_set = v_has_password, updated_at = now()
  WHERE id = t.id;

  UPDATE public.charge_points SET
    status = 'archived', ocpp_id = NULL, ws_connected = false, location_id = NULL, group_id = NULL,
    linked_meter_id = NULL, controlled_by_charge_point_id = NULL, auth_required = false,
    ocpp_password = NULL, ocpp_password_set = false, updated_at = now()
  WHERE id = s.id;

  -- Bestand nach der Zusammenführung und Prüfungen
  SELECT jsonb_build_object(
    'source', jsonb_build_object(
      'status', (SELECT status FROM public.charge_points WHERE id = s.id),
      'ocpp_id', (SELECT ocpp_id FROM public.charge_points WHERE id = s.id),
      'meter_archived', COALESCE((SELECT is_archived FROM public.meters WHERE id = s.linked_meter_id), false),
      'sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = s.id),
      'meter_samples', (SELECT count(*) FROM public.ocpp_meter_samples WHERE charge_point_id = s.id),
      'message_logs', (SELECT count(*) FROM public.ocpp_message_log WHERE charge_point_id = s.id::text),
      'cumulative_readings', (SELECT count(*) FROM public.meter_cumulative_readings WHERE meter_id = s.linked_meter_id),
      'power_readings', (SELECT count(*) FROM public.meter_power_readings_5min WHERE meter_id = s.linked_meter_id)),
    'target', jsonb_build_object(
      'ocpp_id', (SELECT ocpp_id FROM public.charge_points WHERE id = t.id),
      'ocpp_link', (SELECT ocpp_link FROM public.charge_points WHERE id = t.id),
      'linked_meter_id', (SELECT linked_meter_id FROM public.charge_points WHERE id = t.id),
      'sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = t.id),
      'modbus_sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = t.id AND source = 'modbus'),
      'modbus_energy_kwh', (SELECT COALESCE(sum(energy_kwh), 0) FROM public.charging_sessions WHERE charge_point_id = t.id AND source = 'modbus'),
      'moved_energy_kwh', (SELECT COALESCE(sum(energy_kwh), 0) FROM public.charging_sessions WHERE charge_point_id = t.id AND id = ANY(v_session_ids)),
      'meter_samples', (SELECT count(*) FROM public.ocpp_meter_samples WHERE charge_point_id = t.id),
      'message_logs', (SELECT count(*) FROM public.ocpp_message_log WHERE charge_point_id = t.id::text),
      'cumulative_readings', (SELECT count(*) FROM public.meter_cumulative_readings WHERE meter_id = t.linked_meter_id),
      'power_readings', (SELECT count(*) FROM public.meter_power_readings_5min WHERE meter_id = t.linked_meter_id)),
    'invoices', public.charge_point_merge_invoice_fingerprint(v_session_ids)
  ) INTO v_after;

  v_checks := jsonb_build_array(
    public.charge_point_merge_check('sessions_moved', v_counts->'sessions', v_moved->'sessions'),
    public.charge_point_merge_check('energy_moved', v_counts->'energy_kwh', v_after->'target'->'moved_energy_kwh'),
    public.charge_point_merge_check('meter_samples_kept', v_source_before->'meter_samples', v_after->'source'->'meter_samples'),
    public.charge_point_merge_check('message_logs_moved', v_counts->'message_logs', v_moved->'message_logs'),
    public.charge_point_merge_check('meter_records_moved', v_counts->'meter_records', v_moved->'meter_records'),
    public.charge_point_merge_check('access_logs_moved', v_counts->'access_logs', v_moved->'access_logs'),
    public.charge_point_merge_check('cumulative_readings_moved', v_counts->'cumulative_readings', v_moved->'cumulative_readings'),
    public.charge_point_merge_check('power_readings_moved', v_counts->'power_readings', v_moved->'power_readings'),
    public.charge_point_merge_check('source_empty', to_jsonb(0), to_jsonb(
      (v_after->'source'->>'sessions')::bigint + (v_after->'source'->>'message_logs')::bigint
      + (v_after->'source'->>'cumulative_readings')::bigint + (v_after->'source'->>'power_readings')::bigint)),
    public.charge_point_merge_check('target_sessions_total',
      to_jsonb((v_target_before->>'sessions')::bigint + (v_moved->>'sessions')::bigint), v_after->'target'->'sessions'),
    public.charge_point_merge_check('target_samples_total',
      to_jsonb((v_target_before->>'meter_samples')::bigint + (v_moved->>'meter_samples')::bigint), v_after->'target'->'meter_samples'),
    public.charge_point_merge_check('target_readings_total',
      to_jsonb((v_target_before->>'cumulative_readings')::bigint + (v_target_before->>'power_readings')::bigint
        + (v_moved->>'cumulative_readings')::bigint + (v_moved->>'power_readings')::bigint),
      to_jsonb((v_after->'target'->>'cumulative_readings')::bigint + (v_after->'target'->>'power_readings')::bigint)),
    public.charge_point_merge_check('modbus_sessions_unchanged',
      jsonb_build_array(v_target_before->'modbus_sessions', v_target_before->'modbus_energy_kwh'),
      jsonb_build_array(v_after->'target'->'modbus_sessions', v_after->'target'->'modbus_energy_kwh')),
    public.charge_point_merge_check('invoices_unchanged', v_invoices_before, v_after->'invoices'),
    public.charge_point_merge_check('source_archived', to_jsonb('archived'::text), v_after->'source'->'status'),
    public.charge_point_merge_check('source_meter_archived', to_jsonb(s.linked_meter_id IS NOT NULL), v_after->'source'->'meter_archived'),
    public.charge_point_merge_check('target_ocpp_id', to_jsonb(v_ocpp_id), v_after->'target'->'ocpp_id'),
    public.charge_point_merge_check('ocpp_link_unchanged', to_jsonb(t.ocpp_link), v_after->'target'->'ocpp_link')
  );
  SELECT string_agg(c->>'key', ', ') INTO v_failed FROM jsonb_array_elements(v_checks) c WHERE NOT (c->>'ok')::boolean;
  IF v_failed IS NOT NULL THEN
    RAISE EXCEPTION 'merge_verification_failed: %', v_failed USING ERRCODE = 'P0001';
  END IF;

  v_report := jsonb_build_object(
    'version', 2, 'samples_kept_at_source', true, 'started_at', v_started, 'finished_at', clock_timestamp(),
    'source_before', v_source_before, 'target_before', v_target_before,
    'expected', v_counts, 'moved', v_moved, 'after', v_after, 'checks', v_checks, 'all_passed', true,
    'sessions', (SELECT COALESCE(jsonb_agg(e - 'id_tag'), '[]'::jsonb) FROM jsonb_array_elements(v_preview->'sessions') e));

  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), t.tenant_id, 'charge_point.merged_into_station', 'charge_point', t.id, t.name,
    jsonb_build_object('source_id', s.id, 'source_name', s.name, 'source_ocpp_id', v_ocpp_id),
    jsonb_build_object('target_id', t.id, 'target_name', t.name, 'source_status', 'archived'),
    jsonb_build_object('counts', v_counts, 'ocpp_link', t.ocpp_link, 'invoices_unchanged', true, 'report', v_report));

  PERFORM set_config('aicono.ocpp_password_marker', '', true);
  PERFORM set_config('aicono.merge_charge_point', '', true);
  RETURN jsonb_build_object('source_id', s.id, 'target_id', t.id, 'counts', v_counts, 'status', 'merged', 'report', v_report);
END $$;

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
          'status', m.status, 'expected_total', m.expected_total, 'moved_total', m.moved_total, 'steps', m.step_count,
          'failed_steps', (SELECT count(*) FROM public.charge_point_sample_move_steps st WHERE st.move_id = m.id AND NOT st.ok),
          'started_at', m.created_at, 'finished_at', m.finished_at,
          'sample_first_at', m.sample_first_at, 'sample_last_at', m.sample_last_at)
        FROM public.charge_point_sample_moves m
        WHERE m.source_charge_point_id::text = a.before->>'source_id' AND m.status IN ('completed', 'stopped')
        ORDER BY m.finished_at DESC NULLS LAST LIMIT 1)
    ) ORDER BY a.created_at DESC), '[]'::jsonb)
    FROM public.audit_logs a
    WHERE a.action = 'charge_point.merged_into_station' AND a.entity_type = 'charge_point'
      AND a.entity_id = p_charge_point_id AND a.tenant_id = v_tenant
  );
END $$;

REVOKE ALL ON FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.charge_point_merge_reports(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_merge_reports(uuid) TO authenticated, service_role;