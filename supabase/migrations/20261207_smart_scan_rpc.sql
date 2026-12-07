-- Migration : RPC robuste et atomique validate_entry_scan pour Smart Scan
-- Gère SUPER_ADMIN, EVENT_MANAGER et GATEKEEPER avec vérification stricte des rôles et des attributions (event_staff).
-- Garantit l'idempotence, l'incrémentation atomique et l'écriture dans scan_logs en une seule transaction.

CREATE OR REPLACE FUNCTION public.validate_entry_scan(
  p_token text,
  p_scanner_device_id text DEFAULT NULL,
  p_entries_requested integer DEFAULT 1,
  p_idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_user_role text;
  v_user_status text;
  v_clean_token text := lower(
    NULLIF(
      btrim(regexp_replace(COALESCE(p_token, ''), '[/?#.,;:!)\]]+$', '')),
      ''
    )
  );
  v_inv record;
  v_ev record;
  v_device record;
  v_device_uuid uuid;
  v_has_access boolean := false;
  v_table_name text;
  v_guest_name text;
  v_max_entries integer;
  v_validated_entries integer;
  v_next_entries integer;
  v_next_status text;
  v_outcome text;
  v_short_code text;
  v_existing_log record;
  v_scan_log_id uuid;
  v_meta jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Utilisateur non authentifié.';
  END IF;

  -- 1) Vérifier le profil utilisateur et son rôle dans staff_users
  SELECT role, status
  INTO v_user_role, v_user_status
  FROM public.staff_users
  WHERE id = v_uid
  LIMIT 1;

  IF NOT FOUND OR v_user_status <> 'active' THEN
    RAISE EXCEPTION 'Compte staff inactif ou introuvable.';
  END IF;

  IF v_user_role NOT IN ('SUPER_ADMIN', 'EVENT_MANAGER', 'GATEKEEPER') THEN
    RAISE EXCEPTION 'Personnel non autorisé au contrôle d’accès.';
  END IF;

  IF v_clean_token IS NULL OR length(v_clean_token) < 3 THEN
    RAISE EXCEPTION 'Code QR ou code court requis.';
  END IF;

  -- 2) Trouver l'invitation par public_token ou short_code (insensible à la casse)
  SELECT i.*
  INTO v_inv
  FROM public.invitations i
  WHERE lower(btrim(i.public_token)) = v_clean_token
     OR (i.short_code IS NOT NULL AND lower(btrim(i.short_code)) = v_clean_token)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'outcome', 'INVALID',
      'message', 'Aucune invitation correspondante trouvée pour ce code.',
      'guestName', 'Inconnu',
      'tableName', '',
      'invitationType', 'solo',
      'validatedEntries', 0,
      'maxEntries', 0,
      'shortCode', upper(left(v_clean_token, 12))
    );
  END IF;

  -- 3) Charger l'événement associé
  SELECT e.*
  INTO v_ev
  FROM public.events e
  WHERE e.id = v_inv.event_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Événement introuvable pour cette invitation.';
  END IF;

  -- 4) Vérification des permissions selon le rôle
  IF v_user_role = 'SUPER_ADMIN' THEN
    v_has_access := true;
  ELSIF v_user_role = 'EVENT_MANAGER' THEN
    -- EVENT_MANAGER a accès si propriétaire ou affecté via event_staff
    IF v_ev.owner_uid = v_uid OR EXISTS (
      SELECT 1 FROM public.event_staff es
      WHERE es.event_id = v_ev.id AND es.user_uid = v_uid AND es.status = 'active'
    ) THEN
      v_has_access := true;
    END IF;
  ELSIF v_user_role = 'GATEKEEPER' THEN
    -- GATEKEEPER strictement restreint aux événements qui lui sont attribués dans event_staff
    IF EXISTS (
      SELECT 1 FROM public.event_staff es
      WHERE es.event_id = v_ev.id AND es.user_uid = v_uid AND es.status = 'active'
    ) THEN
      v_has_access := true;
    END IF;
  END IF;

  IF NOT v_has_access THEN
    RAISE EXCEPTION 'Personnel non autorisé à scanner cet événement.';
  END IF;

  -- 4b) Vérification du terminal scanner si p_scanner_device_id est fourni
  IF NULLIF(btrim(COALESCE(p_scanner_device_id, '')), '') IS NOT NULL THEN
    BEGIN
      v_device_uuid := btrim(p_scanner_device_id)::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RAISE EXCEPTION 'Identifiant d’appareil scanner invalide.';
    END;

    SELECT sd.*
    INTO v_device
    FROM public.scanner_devices sd
    WHERE sd.id = v_device_uuid
    LIMIT 1;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Appareil scanner non enregistré.';
    END IF;

    IF v_device.event_id <> v_ev.id THEN
      RAISE EXCEPTION 'Cet appareil scanner n’est pas associé à cet événement.';
    END IF;

    IF lower(COALESCE(v_device.status, '')) <> 'active' THEN
      RAISE EXCEPTION 'Cet appareil scanner est révoqué ou désactivé.';
    END IF;

    IF v_device.expires_at IS NOT NULL AND v_device.expires_at <= now() THEN
      RAISE EXCEPTION 'Cet appareil scanner a expiré.';
    END IF;
  END IF;

  -- 5) Gestion de l'idempotence si une clé est fournie
  IF p_idempotency_key IS NOT NULL AND length(trim(p_idempotency_key)) > 0 THEN
    SELECT sl.*, sl.details->>'guestName' as g_name
    INTO v_existing_log
    FROM public.scan_logs sl
    WHERE sl.invitation_id = v_inv.id
      AND sl.details->>'idempotencyKey' = trim(p_idempotency_key)
    LIMIT 1;

    IF FOUND THEN
      -- Déjà traité avec la même clé, on renvoie le résultat mémorisé
      RETURN jsonb_build_object(
        'outcome', v_existing_log.outcome,
        'message', 'Requête déjà traitée (idempotence).',
        'guestName', COALESCE(v_existing_log.details->>'guestName', v_inv.guest_name),
        'tableName', COALESCE(v_inv.metadata->>'tableName', ''),
        'invitationType', v_inv.invitation_type,
        'validatedEntries', COALESCE((v_existing_log.details->>'validatedEntries')::integer, v_inv.validated_entries),
        'maxEntries', v_inv.max_entries,
        'shortCode', COALESCE(v_inv.short_code, '')
      );
    END IF;
  END IF;

  -- 6) Nom d'invité et nom de table
  v_guest_name := COALESCE(NULLIF(btrim(v_inv.guest_name), ''), 'Invité');
  v_max_entries := GREATEST(1, COALESCE(v_inv.max_entries, 1));
  v_validated_entries := GREATEST(0, COALESCE(v_inv.validated_entries, 0));
  v_short_code := COALESCE(v_inv.short_code, '');

  IF v_inv.seating_table_id IS NOT NULL THEN
    SELECT st.name INTO v_table_name
    FROM public.seating_tables st
    WHERE st.id = v_inv.seating_table_id
    LIMIT 1;
  END IF;
  v_table_name := COALESCE(v_table_name, v_inv.metadata->>'tableName', '');

  -- 7) Vérifications de statut et de capacité
  IF v_inv.status = 'revoked' THEN
    INSERT INTO public.scan_logs (event_id, invitation_id, scanner_device_id, scanned_by, outcome, details)
    VALUES (v_ev.id, v_inv.id, p_scanner_device_id, v_uid, 'REVOKED', jsonb_build_object('guestName', v_guest_name, 'shortCode', v_short_code, 'idempotencyKey', p_idempotency_key));
    
    RETURN jsonb_build_object(
      'outcome', 'REVOKED',
      'message', 'Cette invitation a été révoquée. Accès refusé.',
      'guestName', v_guest_name,
      'tableName', v_table_name,
      'invitationType', v_inv.invitation_type,
      'validatedEntries', v_validated_entries,
      'maxEntries', v_max_entries,
      'shortCode', v_short_code
    );
  END IF;

  IF v_inv.status = 'used' OR v_validated_entries >= v_max_entries THEN
    INSERT INTO public.scan_logs (event_id, invitation_id, scanner_device_id, scanned_by, outcome, details)
    VALUES (v_ev.id, v_inv.id, p_scanner_device_id, v_uid, 'ALREADY_USED', jsonb_build_object('guestName', v_guest_name, 'shortCode', v_short_code, 'idempotencyKey', p_idempotency_key));

    RETURN jsonb_build_object(
      'outcome', 'ALREADY_USED',
      'message', format('Invitation déjà utilisée (%s/%s). Entrée refusée.', v_validated_entries, v_max_entries),
      'guestName', v_guest_name,
      'tableName', v_table_name,
      'invitationType', v_inv.invitation_type,
      'validatedEntries', v_validated_entries,
      'maxEntries', v_max_entries,
      'shortCode', v_short_code
    );
  END IF;

  -- 8) Incrémentation atomique sécurisée
  v_next_entries := v_validated_entries + GREATEST(1, p_entries_requested);
  IF v_next_entries > v_max_entries THEN
    v_next_entries := v_max_entries;
  END IF;

  v_next_status := CASE WHEN v_next_entries >= v_max_entries THEN 'used' ELSE 'active' END;
  v_outcome := CASE WHEN v_next_entries < v_max_entries THEN 'PARTIAL_ENTRY' ELSE 'VALID' END;

  UPDATE public.invitations
  SET validated_entries = v_next_entries,
      status = v_next_status,
      updated_at = now()
  WHERE id = v_inv.id
    AND validated_entries = v_validated_entries;

  IF NOT FOUND THEN
    -- Conflit de concurrence détecté, l'invitation vient d'être mise à jour par un autre poste
    RETURN jsonb_build_object(
      'outcome', 'ALREADY_USED',
      'message', 'Cette invitation vient d’être scannée simultanément sur un autre poste.',
      'guestName', v_guest_name,
      'tableName', v_table_name,
      'invitationType', v_inv.invitation_type,
      'validatedEntries', v_max_entries,
      'maxEntries', v_max_entries,
      'shortCode', v_short_code
    );
  END IF;

  -- 9) Enregistrement du journal de scan atomique
  v_meta := COALESCE(v_inv.metadata, '{}'::jsonb);
  
  INSERT INTO public.scan_logs (event_id, invitation_id, scanner_device_id, scanned_by, outcome, details)
  VALUES (
    v_ev.id,
    v_inv.id,
    p_scanner_device_id,
    v_uid,
    v_outcome::public.scan_outcome,
    jsonb_build_object(
      'guestName', v_guest_name,
      'shortCode', v_short_code,
      'validatedEntries', v_next_entries,
      'maxEntries', v_max_entries,
      'idempotencyKey', p_idempotency_key
    )
  )
  RETURNING id INTO v_scan_log_id;

  IF v_scan_log_id IS NOT NULL THEN
    v_meta := jsonb_set(v_meta, '{lastScanLogId}', to_jsonb(v_scan_log_id), true);
    UPDATE public.invitations SET metadata = v_meta WHERE id = v_inv.id;
  END IF;

  RETURN jsonb_build_object(
    'outcome', v_outcome,
    'message', CASE
      WHEN v_outcome = 'PARTIAL_ENTRY' THEN format('Entrée partielle validée (%s/%s). Il reste %s place(s).', v_next_entries, v_max_entries, v_max_entries - v_next_entries)
      ELSE format('Entrée validée (%s/%s). Bienvenue !', v_next_entries, v_max_entries)
    END,
    'guestName', v_guest_name,
    'tableName', v_table_name,
    'invitationType', v_inv.invitation_type,
    'validatedEntries', v_next_entries,
    'maxEntries', v_max_entries,
    'shortCode', v_short_code
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_entry_scan(text, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_entry_scan(text, text, integer, text) TO authenticated;
