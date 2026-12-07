-- Migration corrective : Synchronisation complète scanner_devices + register_scanner_device + validate_entry_scan (uuid)
-- Compatible avec le schéma Supabase distant (hpmbyojbdhcfiohboafe) sans perte de données ni surcharge RPC.

-- ============================================================================
-- 1) PRÉ-VÉRIFICATION NON DESTRUCTIVE DES SIGNATURES, DÉPENDANCES ET COLONNES
-- ============================================================================
DO $$
DECLARE
  v_proc record;
  v_dep_count integer;
  v_has_label boolean;
BEGIN
  -- Inspecter toutes les signatures existantes de public.validate_entry_scan
  FOR v_proc IN
    SELECT p.oid, p.oid::regprocedure::text AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'validate_entry_scan'
  LOOP
    RAISE NOTICE 'Signature validate_entry_scan détectée : % (oid=%)', v_proc.sig, v_proc.oid;

    -- Supprimer uniquement l'éventuelle surcharge accidentelle (text, text, integer, text)
    -- si aucune dépendance externe ne bloque sa suppression.
    IF v_proc.sig = 'validate_entry_scan(text,text,integer,text)'
       OR v_proc.sig = 'public.validate_entry_scan(text, text, integer, text)' THEN
      SELECT count(*)
      INTO v_dep_count
      FROM pg_depend d
      WHERE d.refobjid = v_proc.oid
        AND d.deptype IN ('n', 'a', 'i')
        AND d.objid <> v_proc.oid;

      IF v_dep_count = 0 THEN
        EXECUTE format('DROP FUNCTION %s', v_proc.oid::regprocedure);
        RAISE NOTICE 'Surcharge text obsolète supprimée sans impact : %', v_proc.sig;
      ELSE
        RAISE EXCEPTION 'Suppression bloquée : % possède % dépendance(s).', v_proc.sig, v_dep_count;
      END IF;
    END IF;
  END LOOP;

  -- Vérifier et aligner les colonnes de public.scanner_devices sans supprimer de colonne existante
  IF to_regclass('public.scanner_devices') IS NOT NULL THEN
    ALTER TABLE public.scanner_devices
      ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid(),
      ADD COLUMN IF NOT EXISTS event_id uuid,
      ADD COLUMN IF NOT EXISTS user_uid uuid,
      ADD COLUMN IF NOT EXISTS device_label text,
      ADD COLUMN IF NOT EXISTS status text DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS expires_at timestamptz,
      ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

    SELECT EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'scanner_devices'
        AND column_name = 'label'
    )
    INTO v_has_label;

    IF v_has_label THEN
      EXECUTE '
        UPDATE public.scanner_devices
        SET device_label = COALESCE(NULLIF(btrim(device_label), ''''), NULLIF(btrim(label), ''''), ''Terminal Smart Scan'')
        WHERE device_label IS NULL OR btrim(device_label) = ''''
      ';
    END IF;
  END IF;
END
$$;

-- ============================================================================
-- 2) GARDE ANTI-RÉACTIVATION DES APPAREILS RÉVOQUÉS + POLITIQUES RLS
-- ============================================================================
CREATE OR REPLACE FUNCTION public.prevent_revoked_scanner_device_reactivation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF lower(COALESCE(OLD.status, '')) = 'revoked'
     AND lower(COALESCE(NEW.status, '')) <> 'revoked' THEN
    RAISE EXCEPTION 'Un appareil révoqué ne peut pas être réactivé. Enregistrez un nouveau terminal.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_revoked_scanner_device_reactivation ON public.scanner_devices;
CREATE TRIGGER trg_prevent_revoked_scanner_device_reactivation
  BEFORE UPDATE ON public.scanner_devices
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_revoked_scanner_device_reactivation();

ALTER TABLE public.scanner_devices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "scanner_devices_select_authorized" ON public.scanner_devices;
CREATE POLICY "scanner_devices_select_authorized"
  ON public.scanner_devices
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_users su
      WHERE su.id = auth.uid()
        AND su.status = 'active'
        AND (
          su.role = 'SUPER_ADMIN'
          OR (
            su.role = 'EVENT_MANAGER'
            AND EXISTS (
              SELECT 1
              FROM public.events e
              WHERE e.id = scanner_devices.event_id
                AND (
                  e.owner_uid = auth.uid()
                  OR EXISTS (
                    SELECT 1
                    FROM public.event_staff es
                    WHERE es.event_id = e.id
                      AND es.user_uid = auth.uid()
                      AND es.status = 'active'
                  )
                )
            )
          )
          OR (
            su.role = 'GATEKEEPER'
            AND EXISTS (
              SELECT 1
              FROM public.event_staff es
              WHERE es.event_id = scanner_devices.event_id
                AND es.user_uid = auth.uid()
                AND es.status = 'active'
            )
            AND (
              scanner_devices.user_uid = auth.uid()
              OR EXISTS (
                SELECT 1
                FROM public.events e
                WHERE e.id = scanner_devices.event_id
                  AND e.owner_uid = scanner_devices.user_uid
              )
              OR EXISTS (
                SELECT 1
                FROM public.staff_users owner_su
                WHERE owner_su.id = scanner_devices.user_uid
                  AND owner_su.status = 'active'
                  AND (
                    owner_su.role = 'SUPER_ADMIN'
                    OR (
                      owner_su.role = 'EVENT_MANAGER'
                      AND EXISTS (
                        SELECT 1
                        FROM public.event_staff es_mgr
                        WHERE es_mgr.event_id = scanner_devices.event_id
                          AND es_mgr.user_uid = scanner_devices.user_uid
                          AND es_mgr.status = 'active'
                      )
                    )
                  )
              )
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "scanner_devices_insert_managers" ON public.scanner_devices;
CREATE POLICY "scanner_devices_insert_managers"
  ON public.scanner_devices
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.staff_users su
      WHERE su.id = auth.uid()
        AND su.status = 'active'
        AND (
          su.role = 'SUPER_ADMIN'
          OR (
            su.role = 'EVENT_MANAGER'
            AND EXISTS (
              SELECT 1
              FROM public.events e
              WHERE e.id = scanner_devices.event_id
                AND (
                  e.owner_uid = auth.uid()
                  OR EXISTS (
                    SELECT 1
                    FROM public.event_staff es
                    WHERE es.event_id = e.id
                      AND es.user_uid = auth.uid()
                      AND es.status = 'active'
                      AND es.assigned_role = 'EVENT_MANAGER'
                  )
                )
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS "scanner_devices_update_managers" ON public.scanner_devices;
CREATE POLICY "scanner_devices_update_managers"
  ON public.scanner_devices
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.staff_users su
      WHERE su.id = auth.uid()
        AND su.status = 'active'
        AND (
          su.role = 'SUPER_ADMIN'
          OR (
            su.role = 'EVENT_MANAGER'
            AND EXISTS (
              SELECT 1
              FROM public.events e
              WHERE e.id = scanner_devices.event_id
                AND (
                  e.owner_uid = auth.uid()
                  OR EXISTS (
                    SELECT 1
                    FROM public.event_staff es
                    WHERE es.event_id = e.id
                      AND es.user_uid = auth.uid()
                      AND es.status = 'active'
                      AND es.assigned_role = 'EVENT_MANAGER'
                  )
                )
            )
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.staff_users su
      WHERE su.id = auth.uid()
        AND su.status = 'active'
        AND (
          su.role = 'SUPER_ADMIN'
          OR (
            su.role = 'EVENT_MANAGER'
            AND EXISTS (
              SELECT 1
              FROM public.events e
              WHERE e.id = scanner_devices.event_id
                AND (
                  e.owner_uid = auth.uid()
                  OR EXISTS (
                    SELECT 1
                    FROM public.event_staff es
                    WHERE es.event_id = e.id
                      AND es.user_uid = auth.uid()
                      AND es.status = 'active'
                      AND es.assigned_role = 'EVENT_MANAGER'
                  )
                )
            )
          )
        )
    )
  );

-- ============================================================================
-- 3) RPC SÉCURISÉE : register_scanner_device
-- ============================================================================
CREATE OR REPLACE FUNCTION public.register_scanner_device(
  p_event_id uuid,
  p_device_label text,
  p_user_uid uuid DEFAULT NULL,
  p_expires_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_actor record;
  v_target record;
  v_ev record;
  v_target_uid uuid;
  v_clean_label text := NULLIF(left(btrim(COALESCE(p_device_label, '')), 100), '');
  v_expires_at timestamptz := COALESCE(p_expires_at, now() + interval '24 hours');
  v_device_id uuid := gen_random_uuid();
  v_created public.scanner_devices%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Utilisateur non authentifié.';
  END IF;

  SELECT id, role, status
  INTO v_actor
  FROM public.staff_users
  WHERE id = v_uid
  LIMIT 1;

  IF NOT FOUND OR v_actor.status <> 'active' THEN
    RAISE EXCEPTION 'Compte personnel introuvable ou désactivé.';
  END IF;

  IF v_actor.role NOT IN ('SUPER_ADMIN', 'EVENT_MANAGER') THEN
    RAISE EXCEPTION 'Seuls les Super Administrateurs et Gestionnaires peuvent enregistrer un appareil Smart Scan.';
  END IF;

  IF p_event_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant d’événement requis.';
  END IF;

  SELECT id, owner_uid, status
  INTO v_ev
  FROM public.events
  WHERE id = p_event_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Événement introuvable.';
  END IF;

  IF v_actor.role = 'EVENT_MANAGER' THEN
    IF v_ev.owner_uid <> v_uid AND NOT EXISTS (
      SELECT 1
      FROM public.event_staff es
      WHERE es.event_id = p_event_id
        AND es.user_uid = v_uid
        AND es.status = 'active'
        AND es.assigned_role = 'EVENT_MANAGER'
    ) THEN
      RAISE EXCEPTION 'Accès refusé : vous n’êtes pas gestionnaire de cet événement.';
    END IF;
  END IF;

  v_target_uid := COALESCE(p_user_uid, v_uid);

  SELECT id, role, status
  INTO v_target
  FROM public.staff_users
  WHERE id = v_target_uid
  LIMIT 1;

  IF NOT FOUND OR v_target.status <> 'active' THEN
    RAISE EXCEPTION 'L’utilisateur cible du terminal est introuvable ou inactif.';
  END IF;

  IF v_target.role <> 'SUPER_ADMIN'
     AND v_target_uid <> v_ev.owner_uid
     AND NOT EXISTS (
       SELECT 1
       FROM public.event_staff es
       WHERE es.event_id = p_event_id
         AND es.user_uid = v_target_uid
         AND es.status = 'active'
     ) THEN
    RAISE EXCEPTION 'L’utilisateur cible n’est pas affecté activement à cet événement.';
  END IF;

  IF v_clean_label IS NULL OR length(v_clean_label) < 2 THEN
    RAISE EXCEPTION 'Nom du terminal requis (2 caractères minimum).';
  END IF;

  IF v_expires_at <= now() THEN
    RAISE EXCEPTION 'La date d’expiration du terminal doit être dans le futur.';
  END IF;

  -- Verrou transactionnel pour empêcher toute race condition de doublon
  PERFORM pg_advisory_xact_lock(
    hashtext('scanner_devices:' || p_event_id::text || ':' || v_target_uid::text)
  );

  -- Marquer comme expirés les appareils actifs dont l'échéance est dépassée
  UPDATE public.scanner_devices
  SET status = 'expired'
  WHERE event_id = p_event_id
    AND user_uid = v_target_uid
    AND lower(COALESCE(status, '')) = 'active'
    AND expires_at IS NOT NULL
    AND expires_at <= now();

  -- Refuser les doublons actifs
  IF EXISTS (
    SELECT 1
    FROM public.scanner_devices sd
    WHERE sd.event_id = p_event_id
      AND sd.user_uid = v_target_uid
      AND lower(btrim(sd.device_label)) = lower(v_clean_label)
      AND lower(COALESCE(sd.status, '')) = 'active'
      AND (sd.expires_at IS NULL OR sd.expires_at > now())
  ) THEN
    RAISE EXCEPTION 'Un terminal actif portant ce nom existe déjà pour cet utilisateur sur cet événement.';
  END IF;

  INSERT INTO public.scanner_devices (
    id,
    event_id,
    user_uid,
    device_label,
    status,
    expires_at,
    created_at
  )
  VALUES (
    v_device_id,
    p_event_id,
    v_target_uid,
    v_clean_label,
    'active',
    v_expires_at,
    now()
  )
  RETURNING * INTO v_created;

  RETURN to_jsonb(v_created);
END;
$$;

REVOKE ALL ON FUNCTION public.register_scanner_device(uuid, text, uuid, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_scanner_device(uuid, text, uuid, timestamptz) TO authenticated;

-- ============================================================================
-- 4) RPC SYNCHRONISÉE : validate_entry_scan (p_scanner_device_id uuid)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.validate_entry_scan(
  p_token text,
  p_scanner_device_id uuid DEFAULT NULL,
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
  v_raw_input text := btrim(COALESCE(p_token, ''));
  v_extracted_token text;
  v_clean_token text;
  v_entries_requested integer := GREATEST(1, COALESCE(p_entries_requested, 1));
  v_idempotency_key text := NULLIF(btrim(COALESCE(p_idempotency_key, '')), '');
  v_inv record;
  v_ev record;
  v_device record;
  v_has_access boolean := false;
  v_table_name text;
  v_guest_name text;
  v_max_entries integer;
  v_validated_entries integer;
  v_remaining integer;
  v_entries_accepted integer;
  v_next_entries integer;
  v_next_status text;
  v_outcome text;
  v_message text;
  v_short_code text;
  v_existing_log record;
  v_scan_log_id uuid;
  v_meta jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Utilisateur non authentifié.';
  END IF;

  -- 1) Vérifier le profil du personnel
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

  -- 2) Normaliser public_token ou short_code (y compris URL complète)
  IF v_raw_input ~* '/(i|invite|invitation)/' THEN
    v_extracted_token := substring(v_raw_input FROM '/(?:i|invite|invitation)/([^?#\s/]+)');
  ELSE
    v_extracted_token := v_raw_input;
  END IF;

  v_clean_token := lower(
    NULLIF(
      btrim(regexp_replace(COALESCE(v_extracted_token, ''), '[/?#.,;:!)\]]+$', '')),
      ''
    )
  );

  IF v_clean_token IS NULL OR length(v_clean_token) < 3 THEN
    RAISE EXCEPTION 'Code QR ou code court requis.';
  END IF;

  -- 3) Imposer un appareil Smart Scan actif (uuid) avant toute lecture d'invitation
  IF p_scanner_device_id IS NULL THEN
    RAISE EXCEPTION 'Un appareil Smart Scan actif est requis pour valider une entrée.';
  END IF;

  SELECT sd.*
  INTO v_device
  FROM public.scanner_devices sd
  WHERE sd.id = p_scanner_device_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appareil scanner non enregistré.';
  END IF;

  IF lower(COALESCE(v_device.status, '')) = 'revoked' THEN
    RAISE EXCEPTION 'Cet appareil scanner a été révoqué.';
  END IF;

  IF lower(COALESCE(v_device.status, '')) <> 'active' THEN
    RAISE EXCEPTION 'Cet appareil scanner est désactivé ou expiré.';
  END IF;

  IF v_device.expires_at IS NOT NULL AND v_device.expires_at <= now() THEN
    UPDATE public.scanner_devices SET status = 'expired' WHERE id = v_device.id;
    RAISE EXCEPTION 'Cet appareil scanner a expiré.';
  END IF;

  SELECT e.*
  INTO v_ev
  FROM public.events e
  WHERE e.id = v_device.event_id
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Événement associé au terminal introuvable.';
  END IF;

  IF v_user_role = 'SUPER_ADMIN' THEN
    v_has_access := true;
  ELSIF v_user_role = 'EVENT_MANAGER' THEN
    IF v_ev.owner_uid = v_uid OR EXISTS (
      SELECT 1
      FROM public.event_staff es
      WHERE es.event_id = v_ev.id
        AND es.user_uid = v_uid
        AND es.status = 'active'
    ) THEN
      v_has_access := true;
    END IF;
  ELSIF v_user_role = 'GATEKEEPER' THEN
    IF EXISTS (
      SELECT 1
      FROM public.event_staff es
      WHERE es.event_id = v_ev.id
        AND es.user_uid = v_uid
        AND es.status = 'active'
    ) THEN
      v_has_access := true;
    END IF;
  END IF;

  IF NOT v_has_access THEN
    RAISE EXCEPTION 'Personnel non autorisé à scanner cet événement.';
  END IF;

  -- Un GATEKEEPER utilise soit son propre terminal attribué, soit un terminal d'événement provisionné par un responsable autorisé
  IF v_user_role = 'GATEKEEPER' AND v_device.user_uid <> v_uid THEN
    IF v_device.user_uid <> v_ev.owner_uid AND NOT EXISTS (
      SELECT 1
      FROM public.staff_users owner_su
      WHERE owner_su.id = v_device.user_uid
        AND owner_su.status = 'active'
        AND (
          owner_su.role = 'SUPER_ADMIN'
          OR (
            owner_su.role = 'EVENT_MANAGER'
            AND EXISTS (
              SELECT 1
              FROM public.event_staff es_mgr
              WHERE es_mgr.event_id = v_ev.id
                AND es_mgr.user_uid = v_device.user_uid
                AND es_mgr.status = 'active'
            )
          )
        )
    ) THEN
      RAISE EXCEPTION 'Ce terminal est attribué à un autre agent.';
    END IF;
  END IF;

  -- 4) Trouver et verrouiller l'invitation par public_token ou short_code (insensible à la casse)
  SELECT i.*
  INTO v_inv
  FROM public.invitations i
  WHERE lower(btrim(i.public_token)) = v_clean_token
     OR (i.short_code IS NOT NULL AND lower(btrim(i.short_code)) = v_clean_token)
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'outcome', 'INVALID',
      'message', 'Aucune invitation correspondante trouvée pour ce code.',
      'guest_name', 'Inconnu',
      'guestName', 'Inconnu',
      'table_name', '',
      'tableName', '',
      'invitation_type', 'solo',
      'invitationType', 'solo',
      'validated_total', 0,
      'validated_entries', 0,
      'validatedEntries', 0,
      'entries_accepted', 0,
      'entries_requested', v_entries_requested,
      'max_entries', 0,
      'maxEntries', 0,
      'short_code', upper(left(v_clean_token, 12)),
      'shortCode', upper(left(v_clean_token, 12)),
      'log_id', NULL,
      'replayed', false
    );
  END IF;

  -- 5) Vérifier la correspondance entre l'invitation et l'événement du terminal
  IF v_inv.event_id <> v_ev.id THEN
    RETURN jsonb_build_object(
      'outcome', 'INVALID',
      'message', 'Cette invitation appartient à un autre événement que celui de ce terminal.',
      'guest_name', 'Inconnu',
      'guestName', 'Inconnu',
      'table_name', '',
      'tableName', '',
      'invitation_type', 'solo',
      'invitationType', 'solo',
      'validated_total', 0,
      'validated_entries', 0,
      'validatedEntries', 0,
      'entries_accepted', 0,
      'entries_requested', v_entries_requested,
      'max_entries', 0,
      'maxEntries', 0,
      'short_code', upper(left(v_clean_token, 12)),
      'shortCode', upper(left(v_clean_token, 12)),
      'log_id', NULL,
      'replayed', false
    );
  END IF;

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

  -- 8) Idempotence stricte si p_idempotency_key déjà enregistré pour cette invitation
  IF v_idempotency_key IS NOT NULL THEN
    SELECT sl.*
    INTO v_existing_log
    FROM public.scan_logs sl
    WHERE sl.invitation_id = v_inv.id
      AND sl.details->>'idempotencyKey' = v_idempotency_key
    ORDER BY sl.created_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_next_entries := COALESCE(
        NULLIF(v_existing_log.details->>'validatedTotal', '')::integer,
        NULLIF(v_existing_log.details->>'validatedEntries', '')::integer,
        v_validated_entries
      );
      v_entries_accepted := COALESCE(
        NULLIF(v_existing_log.details->>'entriesAccepted', '')::integer,
        0
      );

      RETURN jsonb_build_object(
        'outcome', v_existing_log.outcome::text,
        'message', 'Requête déjà traitée (idempotence).',
        'guest_name', COALESCE(v_existing_log.details->>'guestName', v_guest_name),
        'guestName', COALESCE(v_existing_log.details->>'guestName', v_guest_name),
        'table_name', v_table_name,
        'tableName', v_table_name,
        'invitation_type', v_inv.invitation_type,
        'invitationType', v_inv.invitation_type,
        'validated_total', v_next_entries,
        'validated_entries', v_next_entries,
        'validatedEntries', v_next_entries,
        'entries_accepted', v_entries_accepted,
        'entries_requested', COALESCE(
          NULLIF(v_existing_log.details->>'entriesRequested', '')::integer,
          v_entries_requested
        ),
        'max_entries', v_max_entries,
        'maxEntries', v_max_entries,
        'short_code', v_short_code,
        'shortCode', v_short_code,
        'log_id', v_existing_log.id,
        'replayed', true
      );
    END IF;
  END IF;

  -- 9) Statut révoqué ou déjà consommé
  IF v_inv.status = 'revoked' THEN
    INSERT INTO public.scan_logs (
      event_id,
      invitation_id,
      scanner_device_id,
      scanned_by,
      outcome,
      details
    )
    VALUES (
      v_ev.id,
      v_inv.id,
      v_device.id,
      v_uid,
      'REVOKED'::public.scan_outcome,
      jsonb_build_object(
        'guestName', v_guest_name,
        'shortCode', v_short_code,
        'validatedTotal', v_validated_entries,
        'validatedEntries', v_validated_entries,
        'entriesAccepted', 0,
        'entriesRequested', v_entries_requested,
        'maxEntries', v_max_entries,
        'idempotencyKey', v_idempotency_key
      )
    )
    RETURNING id INTO v_scan_log_id;

    RETURN jsonb_build_object(
      'outcome', 'REVOKED',
      'message', 'Cette invitation a été révoquée. Accès refusé.',
      'guest_name', v_guest_name,
      'guestName', v_guest_name,
      'table_name', v_table_name,
      'tableName', v_table_name,
      'invitation_type', v_inv.invitation_type,
      'invitationType', v_inv.invitation_type,
      'validated_total', v_validated_entries,
      'validated_entries', v_validated_entries,
      'validatedEntries', v_validated_entries,
      'entries_accepted', 0,
      'entries_requested', v_entries_requested,
      'max_entries', v_max_entries,
      'maxEntries', v_max_entries,
      'short_code', v_short_code,
      'shortCode', v_short_code,
      'log_id', v_scan_log_id,
      'replayed', false
    );
  END IF;

  IF v_inv.status = 'used' OR v_validated_entries >= v_max_entries THEN
    INSERT INTO public.scan_logs (
      event_id,
      invitation_id,
      scanner_device_id,
      scanned_by,
      outcome,
      details
    )
    VALUES (
      v_ev.id,
      v_inv.id,
      v_device.id,
      v_uid,
      'ALREADY_USED'::public.scan_outcome,
      jsonb_build_object(
        'guestName', v_guest_name,
        'shortCode', v_short_code,
        'validatedTotal', v_validated_entries,
        'validatedEntries', v_validated_entries,
        'entriesAccepted', 0,
        'entriesRequested', v_entries_requested,
        'maxEntries', v_max_entries,
        'idempotencyKey', v_idempotency_key
      )
    )
    RETURNING id INTO v_scan_log_id;

    RETURN jsonb_build_object(
      'outcome', 'ALREADY_USED',
      'message', format('Invitation déjà utilisée (%s/%s). Entrée refusée.', v_validated_entries, v_max_entries),
      'guest_name', v_guest_name,
      'guestName', v_guest_name,
      'table_name', v_table_name,
      'tableName', v_table_name,
      'invitation_type', v_inv.invitation_type,
      'invitationType', v_inv.invitation_type,
      'validated_total', v_validated_entries,
      'validated_entries', v_validated_entries,
      'validatedEntries', v_validated_entries,
      'entries_accepted', 0,
      'entries_requested', v_entries_requested,
      'max_entries', v_max_entries,
      'maxEntries', v_max_entries,
      'short_code', v_short_code,
      'shortCode', v_short_code,
      'log_id', v_scan_log_id,
      'replayed', false
    );
  END IF;

  -- 10) Incrémentation atomique sous verrou FOR UPDATE
  v_remaining := v_max_entries - v_validated_entries;
  v_entries_accepted := LEAST(v_remaining, v_entries_requested);
  v_next_entries := v_validated_entries + v_entries_accepted;
  v_next_status := CASE WHEN v_next_entries >= v_max_entries THEN 'used' ELSE 'active' END;
  v_outcome := CASE WHEN v_next_entries < v_max_entries THEN 'PARTIAL_ENTRY' ELSE 'VALID' END;
  v_message := CASE
    WHEN v_outcome = 'PARTIAL_ENTRY' THEN
      format('Entrée partielle validée (%s/%s). Il reste %s place(s).', v_next_entries, v_max_entries, v_max_entries - v_next_entries)
    ELSE
      format('Entrée validée (%s/%s). Bienvenue !', v_next_entries, v_max_entries)
  END;

  v_meta := COALESCE(v_inv.metadata, '{}'::jsonb);

  INSERT INTO public.scan_logs (
    event_id,
    invitation_id,
    scanner_device_id,
    scanned_by,
    outcome,
    details
  )
  VALUES (
    v_ev.id,
    v_inv.id,
    v_device.id,
    v_uid,
    v_outcome::public.scan_outcome,
    jsonb_build_object(
      'guestName', v_guest_name,
      'shortCode', v_short_code,
      'validatedTotal', v_next_entries,
      'validatedEntries', v_next_entries,
      'entriesAccepted', v_entries_accepted,
      'entriesRequested', v_entries_requested,
      'maxEntries', v_max_entries,
      'idempotencyKey', v_idempotency_key
    )
  )
  RETURNING id INTO v_scan_log_id;

  IF v_scan_log_id IS NOT NULL THEN
    v_meta := jsonb_set(v_meta, '{lastScanLogId}', to_jsonb(v_scan_log_id), true);
  END IF;

  UPDATE public.invitations
  SET validated_entries = v_next_entries,
      status = v_next_status,
      metadata = v_meta,
      updated_at = now()
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'outcome', v_outcome,
    'message', v_message,
    'guest_name', v_guest_name,
    'guestName', v_guest_name,
    'table_name', v_table_name,
    'tableName', v_table_name,
    'invitation_type', v_inv.invitation_type,
    'invitationType', v_inv.invitation_type,
    'validated_total', v_next_entries,
    'validated_entries', v_next_entries,
    'validatedEntries', v_next_entries,
    'entries_accepted', v_entries_accepted,
    'entries_requested', v_entries_requested,
    'max_entries', v_max_entries,
    'maxEntries', v_max_entries,
    'short_code', v_short_code,
    'shortCode', v_short_code,
    'log_id', v_scan_log_id,
    'replayed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.validate_entry_scan(text, uuid, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.validate_entry_scan(text, uuid, integer, text) TO authenticated;
