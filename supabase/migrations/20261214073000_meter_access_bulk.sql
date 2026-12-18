-- v1.71.0 Zähler-Freigaben eines Benutzers in einem Schritt (Benutzerverwaltung). Wiederholbar.
-- Die Einzel-Funktionen set_user_meter_access / revoke_user_meter_access bleiben unverändert.

-- Zeilen-Audit bleibt für die Einzel-Funktionen; der Sammelschritt schreibt genau einen eigenen Eintrag.
CREATE OR REPLACE FUNCTION public.user_meter_access_audit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r public.user_meter_access%ROWTYPE; v_name text; v_email text;
BEGIN
  IF coalesce(current_setting('app.meter_access_bulk', true), '') = '1' THEN RETURN NULL; END IF;
  IF TG_OP = 'DELETE' THEN r := OLD; ELSE r := NEW; END IF;
  SELECT name INTO v_name FROM public.meters WHERE id = r.meter_id;
  SELECT email INTO v_email FROM public.profiles WHERE user_id = r.user_id;
  INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
  VALUES (auth.uid(), r.tenant_id,
    CASE TG_OP WHEN 'INSERT' THEN 'meter_access.granted' WHEN 'UPDATE' THEN 'meter_access.updated' ELSE 'meter_access.revoked' END,
    'meter', r.meter_id, v_name,
    CASE WHEN TG_OP IN ('UPDATE','DELETE') THEN jsonb_build_object('valid_from', OLD.valid_from, 'valid_to', OLD.valid_to) END,
    CASE WHEN TG_OP IN ('INSERT','UPDATE') THEN jsonb_build_object('valid_from', NEW.valid_from, 'valid_to', NEW.valid_to) END,
    jsonb_build_object('user_id', r.user_id, 'user_email', v_email));
  RETURN NULL;
END $fn$;

-- p_changes: [{"meter_id": uuid, "action": "grant"|"revoke", "valid_from": "JJJJ-MM-TT"|null, "valid_to": "JJJJ-MM-TT"|null}, …]
-- Alles oder nichts: jede Ablehnung ist ein Fehler und macht den ganzen Aufruf rückgängig.
CREATE OR REPLACE FUNCTION public.set_user_meter_access_bulk(p_user_id uuid, p_changes jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE
  v_tenant uuid; v_email text;
  c jsonb; v_meter uuid; v_action text; v_from date; v_to date;
  v_meter_tenant uuid;
  v_ids uuid[] := '{}';
  v_before jsonb; v_after jsonb;
  v_granted integer := 0; v_revoked integer := 0; v_n integer;
BEGIN
  IF p_user_id IS NULL OR p_changes IS NULL OR jsonb_typeof(p_changes) <> 'array' THEN
    RAISE EXCEPTION 'invalid_changes' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_changes) > 1000 THEN
    RAISE EXCEPTION 'too_many_changes' USING ERRCODE = '22023';
  END IF;

  -- Benutzer muss einem Tenant angehören, den der Aufrufer verwalten darf
  SELECT p.tenant_id, p.email INTO v_tenant, v_email FROM public.profiles p WHERE p.user_id = p_user_id;
  IF v_tenant IS NULL OR NOT public.can_manage_meter_access(v_tenant) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- Admins sehen ohnehin alle Zähler; für sie gibt es keine Freigaben
  IF EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_user_id
             AND r.role::text IN ('admin','super_admin','portal_technical')) THEN
    RAISE EXCEPTION 'target_is_admin' USING ERRCODE = '22023';
  END IF;

  -- 1. Alles prüfen, bevor etwas geschrieben wird
  FOR c IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
    BEGIN
      v_meter := (c->>'meter_id')::uuid;
      v_from := nullif(c->>'valid_from', '')::date;
      v_to := nullif(c->>'valid_to', '')::date;
    EXCEPTION WHEN invalid_text_representation OR invalid_datetime_format OR datetime_field_overflow THEN
      RAISE EXCEPTION 'invalid_change' USING ERRCODE = '22023';
    END;
    v_action := c->>'action';
    IF v_meter IS NULL OR v_action IS NULL OR v_action NOT IN ('grant','revoke') THEN
      RAISE EXCEPTION 'invalid_change' USING ERRCODE = '22023';
    END IF;
    IF v_meter = ANY(v_ids) THEN
      RAISE EXCEPTION 'duplicate_meter' USING ERRCODE = '22023';
    END IF;
    SELECT m.tenant_id INTO v_meter_tenant FROM public.meters m WHERE m.id = v_meter;
    IF NOT FOUND OR v_meter_tenant IS DISTINCT FROM v_tenant OR NOT public.can_manage_meter_access(v_meter_tenant) THEN
      RAISE EXCEPTION 'forbidden_meter' USING ERRCODE = '42501';
    END IF;
    IF v_action = 'grant' AND v_from IS NOT NULL AND v_to IS NOT NULL AND v_from > v_to THEN
      RAISE EXCEPTION 'invalid_range' USING ERRCODE = '22023';
    END IF;
    v_ids := v_ids || v_meter;
  END LOOP;

  IF cardinality(v_ids) = 0 THEN
    RETURN jsonb_build_object('user_id', p_user_id, 'changed', false, 'granted', 0, 'revoked', 0);
  END IF;

  -- 2. Stand vorher (gesperrt gegen gleichzeitige Änderungen)
  PERFORM 1 FROM public.user_meter_access a WHERE a.user_id = p_user_id AND a.meter_id = ANY(v_ids) FOR UPDATE;
  SELECT coalesce(jsonb_agg(jsonb_build_object('meter_id', a.meter_id, 'meter', m.name, 'valid_from', a.valid_from, 'valid_to', a.valid_to)
                            ORDER BY m.name, a.meter_id), '[]'::jsonb)
    INTO v_before
  FROM public.user_meter_access a JOIN public.meters m ON m.id = a.meter_id
  WHERE a.user_id = p_user_id AND a.meter_id = ANY(v_ids);

  -- 3. Schreiben, ohne Einzel-Audit je Zeile
  PERFORM set_config('app.meter_access_bulk', '1', true);
  FOR c IN SELECT * FROM jsonb_array_elements(p_changes) LOOP
    v_meter := (c->>'meter_id')::uuid;
    IF c->>'action' = 'revoke' THEN
      DELETE FROM public.user_meter_access WHERE meter_id = v_meter AND user_id = p_user_id;
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_revoked := v_revoked + v_n;
    ELSE
      v_from := nullif(c->>'valid_from', '')::date;
      v_to := nullif(c->>'valid_to', '')::date;
      INSERT INTO public.user_meter_access (tenant_id, meter_id, user_id, valid_from, valid_to, created_by)
      VALUES (v_tenant, v_meter, p_user_id, v_from, v_to, auth.uid())
      ON CONFLICT (meter_id, user_id) DO UPDATE
        SET valid_from = EXCLUDED.valid_from, valid_to = EXCLUDED.valid_to
        WHERE (public.user_meter_access.valid_from, public.user_meter_access.valid_to)
              IS DISTINCT FROM (EXCLUDED.valid_from, EXCLUDED.valid_to);
      GET DIAGNOSTICS v_n = ROW_COUNT;
      v_granted := v_granted + v_n;
    END IF;
  END LOOP;
  PERFORM set_config('app.meter_access_bulk', '', true);

  SELECT coalesce(jsonb_agg(jsonb_build_object('meter_id', a.meter_id, 'meter', m.name, 'valid_from', a.valid_from, 'valid_to', a.valid_to)
                            ORDER BY m.name, a.meter_id), '[]'::jsonb)
    INTO v_after
  FROM public.user_meter_access a JOIN public.meters m ON m.id = a.meter_id
  WHERE a.user_id = p_user_id AND a.meter_id = ANY(v_ids);

  -- 4. Genau ein Audit-Eintrag mit vorher/nachher, nur wenn sich etwas geändert hat
  IF v_before IS DISTINCT FROM v_after THEN
    INSERT INTO public.audit_logs (actor_user_id, tenant_id, action, entity_type, entity_id, entity_label, before, after, metadata)
    VALUES (auth.uid(), v_tenant, 'meter_access.bulk_updated', 'user', p_user_id, v_email,
      jsonb_build_object('grants', v_before), jsonb_build_object('grants', v_after),
      jsonb_build_object('user_id', p_user_id, 'user_email', v_email, 'meters', cardinality(v_ids),
                         'granted_or_changed', v_granted, 'revoked', v_revoked));
  END IF;

  RETURN jsonb_build_object('user_id', p_user_id, 'changed', v_before IS DISTINCT FROM v_after,
                            'granted', v_granted, 'revoked', v_revoked);
END $fn$;

REVOKE ALL ON FUNCTION public.set_user_meter_access_bulk(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_user_meter_access_bulk(uuid, jsonb) TO authenticated, service_role;

-- Die Vollständigkeitsprüfung der Zähler-Sichtbarkeit muss weiter leer sein.
DO $$
DECLARE v text;
BEGIN
  SELECT string_agg(g.kind || ' ' || g.name || ': ' || g.problem, E'\n') INTO v FROM public.meter_visibility_guard() g;
  IF v IS NOT NULL THEN RAISE EXCEPTION E'meter visibility guard:\n%', v; END IF;
END $$;
