-- v1.66.2: Zählerstatistik der Zusammenführung separat vom schnellen Vorschau-Stammdatenblock.
-- Rechnungen und deren Snapshots werden nicht verändert. Die Ausführung verlangt eine aktuelle Vorschau.

CREATE OR REPLACE FUNCTION public.charge_point_merge_preview(p_source_id uuid, p_target_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.charge_points%ROWTYPE;
  t public.charge_points%ROWTYPE;
  v_counts jsonb;
  v_sessions jsonb;
  v_connectors_match boolean;
  v_can_merge boolean;
BEGIN
  SELECT * INTO s FROM public.charge_points WHERE id = p_source_id;
  SELECT * INTO t FROM public.charge_points WHERE id = p_target_id;
  IF s.id IS NULL OR t.id IS NULL THEN RAISE EXCEPTION 'merge_not_found' USING ERRCODE = '22023'; END IF;
  IF s.tenant_id <> t.tenant_id OR NOT public.can_admin_charge_point(s.tenant_id) OR NOT public.can_admin_charge_point(t.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF s.data_source = 'loxone' OR t.data_source <> 'loxone' THEN RAISE EXCEPTION 'merge_connection_mismatch' USING ERRCODE = '22023'; END IF;
  IF s.status = 'archived' THEN RAISE EXCEPTION 'merge_source_archived' USING ERRCODE = '22023'; END IF;
  IF s.controlled_by_charge_point_id IS DISTINCT FROM t.id THEN RAISE EXCEPTION 'merge_source_not_marked' USING ERRCODE = '22023'; END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', cs.id, 'connector_id', cs.connector_id, 'transaction_id', cs.transaction_id, 'id_tag', cs.id_tag,
    'start_time', cs.start_time, 'stop_time', cs.stop_time, 'status', cs.status,
    'energy_kwh', cs.energy_kwh, 'source', cs.source,
    'invoice_linked', EXISTS(SELECT 1 FROM public.charging_invoice_sessions cis WHERE cis.session_id = cs.id)
      OR EXISTS(SELECT 1 FROM public.charging_invoices ci WHERE ci.session_id = cs.id)
  ) ORDER BY cs.start_time), '[]'::jsonb) INTO v_sessions
  FROM public.charging_sessions cs WHERE cs.charge_point_id = s.id;

  SELECT NOT EXISTS (
    SELECT 1 FROM (SELECT connector_id FROM public.charge_point_connectors WHERE charge_point_id = s.id) sc
    FULL OUTER JOIN (SELECT connector_id FROM public.charge_point_connectors WHERE charge_point_id = t.id) tc USING (connector_id)
    WHERE sc.connector_id IS NULL OR tc.connector_id IS NULL
  ) AND EXISTS(SELECT 1 FROM public.charge_point_connectors WHERE charge_point_id = s.id)
  INTO v_connectors_match;

  SELECT jsonb_build_object(
    'sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = s.id),
    'active_sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = s.id AND status = 'active'),
    'energy_kwh', (SELECT COALESCE(sum(energy_kwh), 0) FROM public.charging_sessions WHERE charge_point_id = s.id),
    'target_modbus_sessions', (SELECT count(*) FROM public.charging_sessions WHERE charge_point_id = t.id AND source = 'modbus'),
    'invoice_links', (SELECT count(*) FROM public.charging_invoice_sessions cis JOIN public.charging_sessions cs ON cs.id = cis.session_id WHERE cs.charge_point_id = s.id),
    'direct_invoices', (SELECT count(*) FROM public.charging_invoices ci JOIN public.charging_sessions cs ON cs.id = ci.session_id WHERE cs.charge_point_id = s.id),
    'meter_samples', -1,
    'sample_first_at', (SELECT min(sampled_at) FROM public.ocpp_meter_samples WHERE charge_point_id = s.id),
    'sample_last_at', (SELECT max(sampled_at) FROM public.ocpp_meter_samples WHERE charge_point_id = s.id),
    'message_logs', (SELECT count(*) FROM public.ocpp_message_log WHERE charge_point_id = s.id::text),
    'meter_records', (SELECT count(*) FROM public.charging_session_meter_records WHERE charge_point_id = s.id),
    'access_logs', (SELECT count(*) FROM public.charging_access_log WHERE charge_point_id = s.id),
    'cumulative_readings', -1,
    'power_readings', -1,
    'cumulative_conflicts', -1,
    'power_conflicts', -1,
    'active_profiles', (SELECT count(*) FROM public.charge_point_active_profile WHERE charge_point_id = s.id),
    'pending_commands_open', (SELECT count(*) FROM public.pending_ocpp_commands WHERE charge_point_ocpp_id = s.ocpp_id AND status IN ('pending', 'processing')),
    'completed_commands', (SELECT count(*) FROM public.pending_ocpp_commands WHERE charge_point_ocpp_id = s.ocpp_id AND status NOT IN ('pending', 'processing')),
    'source_capabilities', (SELECT count(*) FROM public.charge_point_capabilities WHERE charge_point_id = s.id),
    'target_capabilities', (SELECT count(*) FROM public.charge_point_capabilities WHERE charge_point_id = t.id),
    'source_credentials', (SELECT count(*) FROM public.charge_point_ocpp_credentials WHERE charge_point_id = s.id),
    'target_credentials', (SELECT count(*) FROM public.charge_point_ocpp_credentials WHERE charge_point_id = t.id),
    'source_storages', (SELECT count(*) FROM public.energy_storages WHERE charge_point_id = s.id),
    'source_adhoc_sessions', (SELECT count(*) FROM public.adhoc_payment_sessions WHERE charge_point_id = s.id),
    'source_roaming_sessions', (SELECT count(*) FROM public.roaming_sessions WHERE charge_point_id = s.id)
  ) INTO v_counts;

  v_can_merge := v_connectors_match
    AND t.linked_meter_id IS NOT NULL
    AND (v_counts->>'active_sessions')::int = 0
    AND (v_counts->>'pending_commands_open')::int = 0
    AND (v_counts->>'target_capabilities')::int = 0
    AND (v_counts->>'target_credentials')::int = 0
    AND (v_counts->>'source_storages')::int = 0
    AND (v_counts->>'source_adhoc_sessions')::int = 0
    AND (v_counts->>'source_roaming_sessions')::int = 0;

  RETURN jsonb_build_object(
    'source', jsonb_build_object('id', s.id, 'name', s.name, 'ocpp_id', s.ocpp_id, 'updated_at', s.updated_at,
      'last_heartbeat', s.last_heartbeat, 'group_id', s.group_id, 'linked_meter_id', s.linked_meter_id),
    'target', jsonb_build_object('id', t.id, 'name', t.name, 'ocpp_link', t.ocpp_link, 'linked_meter_id', t.linked_meter_id),
    'counts', v_counts, 'sessions', v_sessions, 'connectors_match', v_connectors_match, 'can_merge', v_can_merge,
    'target_link_unchanged', true, 'invoices_unchanged', true
  );
END $$;

CREATE OR REPLACE FUNCTION public.merge_charge_point_into_station(p_source_id uuid, p_target_id uuid, p_preview jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  s public.charge_points%ROWTYPE;
  t public.charge_points%ROWTYPE;
  v_preview jsonb;
  v_counts jsonb;
  v_stats jsonb;
  v_ocpp_id text;
  v_password_marker text;
  v_has_password boolean;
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

  PERFORM set_config('aicono.merge_charge_point', '1', true);
  PERFORM set_config('aicono.ocpp_password_marker', '1', true);

  UPDATE public.charging_sessions SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.charging_session_meter_records SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.charging_access_log SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.ocpp_meter_samples SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.ocpp_message_log SET charge_point_id = t.id::text WHERE charge_point_id = s.id::text;

  UPDATE public.meter_cumulative_readings SET meter_id = t.linked_meter_id, tenant_id = t.tenant_id WHERE meter_id = s.linked_meter_id;
  UPDATE public.meter_power_readings_5min SET meter_id = t.linked_meter_id, tenant_id = t.tenant_id WHERE meter_id = s.linked_meter_id;
  UPDATE public.meters SET is_archived = true WHERE id = s.linked_meter_id;

  UPDATE public.charge_point_capabilities SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.charge_point_ocpp_credentials SET charge_point_id = t.id WHERE charge_point_id = s.id;
  UPDATE public.charge_point_connectors dst SET status = src.status, last_status_at = src.last_status_at,
    connector_type = src.connector_type, max_power_kw = src.max_power_kw, name = COALESCE(src.name, dst.name), updated_at = now()
  FROM public.charge_point_connectors src
  WHERE src.charge_point_id = s.id AND dst.charge_point_id = t.id AND dst.connector_id = src.connector_id;

  INSERT INTO public.pending_ocpp_commands (charge_point_ocpp_id, command, payload, status)
  SELECT v_ocpp_id, 'ClearChargingProfile',
    jsonb_build_object('connectorId', connector_id, 'chargingProfilePurpose', profile_purpose), 'pending'
  FROM public.charge_point_active_profile WHERE charge_point_id = s.id;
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

  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), t.tenant_id, 'charge_point.merged_into_station', 'charge_point', t.id, t.name,
    jsonb_build_object('source_id', s.id, 'source_name', s.name, 'source_ocpp_id', v_ocpp_id),
    jsonb_build_object('target_id', t.id, 'target_name', t.name, 'source_status', 'archived'),
    jsonb_build_object('counts', v_counts, 'ocpp_link', t.ocpp_link, 'invoices_unchanged', true));

  PERFORM set_config('aicono.ocpp_password_marker', '', true);
  PERFORM set_config('aicono.merge_charge_point', '', true);
  RETURN jsonb_build_object('source_id', s.id, 'target_id', t.id, 'counts', v_counts, 'status', 'merged');
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_merge_meter_stats(p_source_id uuid, p_target_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE s public.charge_points%ROWTYPE; t public.charge_points%ROWTYPE;
BEGIN
  SELECT * INTO s FROM public.charge_points WHERE id = p_source_id;
  SELECT * INTO t FROM public.charge_points WHERE id = p_target_id;
  IF s.id IS NULL OR t.id IS NULL OR s.tenant_id IS DISTINCT FROM t.tenant_id
     OR NOT public.can_admin_charge_point(s.tenant_id) OR NOT public.can_admin_charge_point(t.tenant_id) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'cumulative_readings', (SELECT count(*) FROM public.meter_cumulative_readings WHERE meter_id = s.linked_meter_id),
    'power_readings', (SELECT count(*) FROM public.meter_power_readings_5min WHERE meter_id = s.linked_meter_id),
    'cumulative_conflicts', (SELECT count(*) FROM public.meter_cumulative_readings a JOIN public.meter_cumulative_readings b ON b.meter_id = t.linked_meter_id AND b.reading_at = a.reading_at WHERE a.meter_id = s.linked_meter_id),
    'power_conflicts', (SELECT count(*) FROM public.meter_power_readings_5min a JOIN public.meter_power_readings_5min b ON b.meter_id = t.linked_meter_id AND b.bucket = a.bucket AND b.resolution_minutes = a.resolution_minutes WHERE a.meter_id = s.linked_meter_id)
  );
END $$;

CREATE OR REPLACE FUNCTION public.charge_point_merge_sample_count(p_source_id uuid, p_target_id uuid)
RETURNS bigint LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_tenant uuid; v_target_tenant uuid; v_count bigint;
BEGIN
  SELECT tenant_id INTO v_tenant FROM public.charge_points WHERE id = p_source_id;
  SELECT tenant_id INTO v_target_tenant FROM public.charge_points WHERE id = p_target_id;
  IF v_tenant IS NULL OR v_tenant IS DISTINCT FROM v_target_tenant
     OR NOT public.can_admin_charge_point(v_tenant) OR NOT public.can_admin_charge_point(v_target_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  SELECT count(*) INTO v_count FROM public.ocpp_meter_samples WHERE charge_point_id = p_source_id;
  RETURN v_count;
END $$;

REVOKE ALL ON FUNCTION public.charge_point_merge_preview(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_merge_preview(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.charge_point_merge_meter_stats(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_merge_meter_stats(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.charge_point_merge_sample_count(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.charge_point_merge_sample_count(uuid, uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.charge_point_merge_preview(uuid, uuid) IS 'Nur Lesen: aktuelle Daten und Sperrprüfung für das manuelle Zusammenführen einer markierten OCPP-Quelle mit ihrer Modbus-Station.';
COMMENT ON FUNCTION public.merge_charge_point_into_station(uuid, uuid, jsonb) IS 'Manuell nach Prüfung: transaktionale Zusammenführung mit aktueller Vorschau; Rechnungen bleiben unverändert, Quelle wird archiviert.';