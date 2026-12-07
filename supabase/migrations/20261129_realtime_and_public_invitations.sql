-- Migration : Supabase Realtime pour le tableau de bord / suivi en direct
-- + accès public sécurisé (RPC SECURITY DEFINER & Storage public read) pour l'ouverture des invitations sur d'autres téléphones.

-- 1) Activation de la publication Supabase Realtime sur les tables de suivi et d'administration
DO $$
DECLARE
  v_table text;
  v_tables text[] := ARRAY[
    'events',
    'invitations',
    'guests',
    'companions',
    'seating_tables',
    'program_items',
    'drink_options',
    'guestbook_messages',
    'scan_logs',
    'audit_logs'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY v_tables LOOP
      IF to_regclass('public.' || v_table) IS NOT NULL THEN
        EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL', v_table);
        IF NOT EXISTS (
          SELECT 1
          FROM pg_publication_tables
          WHERE pubname = 'supabase_realtime'
            AND schemaname = 'public'
            AND tablename = v_table
        ) THEN
          EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
        END IF;
      END IF;
    END LOOP;
  END IF;
END
$$;

-- 2) Lecture publique Storage pour les médias et musiques d'invitation sur téléphones invités (anon)
UPDATE storage.buckets
SET public = true
WHERE id IN ('event-media', 'event-covers', 'event-audio');

DO $$
DECLARE
  v_sig text;
BEGIN
  FOR v_sig IN
    SELECT p.oid::regprocedure::text
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'can_access_event_text'
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO anon, authenticated', v_sig);
  END LOOP;
END
$$;

DROP POLICY IF EXISTS "Public read access for event media" ON storage.objects;
CREATE POLICY "Public read access for event media"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'event-media');

DROP POLICY IF EXISTS "Public read access for event covers" ON storage.objects;
CREATE POLICY "Public read access for event covers"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'event-covers');

DROP POLICY IF EXISTS "Public read access for event audio" ON storage.objects;
CREATE POLICY "Public read access for event audio"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'event-audio');

-- 3) RPC publique sécurisée : lecture d'une invitation par son jeton public (y compris musique de fond, programme et boissons)
CREATE OR REPLACE FUNCTION public.get_public_invitation_by_token(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_token text := NULLIF(btrim(p_token), '');
  v_inv record;
  v_ev record;
  v_table_name text;
  v_companions jsonb := '[]'::jsonb;
  v_program jsonb := '[]'::jsonb;
  v_drinks jsonb := '[]'::jsonb;
BEGIN
  IF v_clean_token IS NULL OR length(v_clean_token) < 12 THEN
    RETURN NULL;
  END IF;

  SELECT i.*
  INTO v_inv
  FROM public.invitations i
  WHERE i.public_token = v_clean_token
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT e.*
  INTO v_ev
  FROM public.events e
  WHERE e.id = v_inv.event_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_inv.seating_table_id IS NOT NULL THEN
    SELECT st.name INTO v_table_name
    FROM public.seating_tables st
    WHERE st.id = v_inv.seating_table_id
    LIMIT 1;
  END IF;

  SELECT COALESCE(jsonb_agg(c.full_name ORDER BY c.created_at ASC), '[]'::jsonb)
  INTO v_companions
  FROM public.companions c
  WHERE c.invitation_id = v_inv.id;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'title', p.title,
        'description', p.description,
        'sort_order', p.sort_order,
        'starts_at', p.starts_at
      )
      ORDER BY p.sort_order ASC
    ),
    '[]'::jsonb
  )
  INTO v_program
  FROM (
    SELECT id, title, description, sort_order, starts_at
    FROM public.program_items
    WHERE event_id = v_ev.id
    ORDER BY sort_order ASC
    LIMIT 20
  ) p;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'label', d.name,
        'category', CASE
          WHEN lower(COALESCE(d.category, 'soft')) IN ('alcohol', 'alcoholic') THEN 'alcohol'
          ELSE 'soft'
        END,
        'is_available', d.is_available
      )
      ORDER BY d.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_drinks
  FROM (
    SELECT id, name, category, is_available
    FROM public.drink_options
    WHERE event_id = v_ev.id
      AND is_available = true
    ORDER BY name ASC
    LIMIT 40
  ) d;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_ev.id,
      'owner_uid', v_ev.owner_uid,
      'name', v_ev.name,
      'event_type', v_ev.event_type,
      'starts_at', v_ev.starts_at,
      'venue_name', v_ev.venue_name,
      'theme_key', v_ev.theme_key,
      'cover_image_path', v_ev.cover_image_path,
      'cover_image_url', v_ev.cover_image_url,
      'background_music_path', v_ev.background_music_path,
      'background_music_url', v_ev.background_music_url,
      'background_music_title', v_ev.background_music_title,
      'design_config', COALESCE(v_ev.design_config, '{}'::jsonb),
      'invitation_config', COALESCE(v_ev.invitation_config, '{}'::jsonb)
    ),
    'invitation', jsonb_build_object(
      'id', v_inv.id,
      'event_id', v_inv.event_id,
      'public_token', v_inv.public_token,
      'short_code', v_inv.short_code,
      'guest_name', v_inv.guest_name,
      'invitation_type', v_inv.invitation_type,
      'max_entries', v_inv.max_entries,
      'validated_entries', v_inv.validated_entries,
      'qr_version', v_inv.qr_version,
      'status', v_inv.status,
      'rsvp_status', v_inv.rsvp_status,
      'selected_drinks', COALESCE(to_jsonb(v_inv.selected_drinks), '[]'::jsonb),
      'metadata', COALESCE(v_inv.metadata, '{}'::jsonb),
      'table_name', COALESCE(v_table_name, v_inv.metadata->>'tableName', ''),
      'updated_at', v_inv.updated_at
    ),
    'table_name', COALESCE(v_table_name, v_inv.metadata->>'tableName', ''),
    'companion_names', v_companions,
    'program_snapshot', v_program,
    'drinks_snapshot', v_drinks
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_invitation_by_token(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_invitation_by_token(text) TO anon, authenticated;

-- 4) RPC publique sécurisée : enregistrement RSVP + choix de boissons depuis le téléphone d'un invité
CREATE OR REPLACE FUNCTION public.submit_public_rsvp_and_drinks(
  p_token text,
  p_rsvp_status text,
  p_selected_drinks text[] DEFAULT ARRAY[]::text[],
  p_attending_count integer DEFAULT NULL,
  p_companion_names text[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_token text := NULLIF(btrim(p_token), '');
  v_inv record;
  v_meta jsonb;
  v_max_entries integer;
  v_clamped_count integer;
  v_clean_drinks text[];
  v_clean_companions text[];
BEGIN
  IF v_clean_token IS NULL OR length(v_clean_token) < 12 THEN
    RAISE EXCEPTION 'Jeton d''invitation public invalide.';
  END IF;

  IF p_rsvp_status NOT IN ('confirmed', 'declined') THEN
    RAISE EXCEPTION 'Statut RSVP invalide.';
  END IF;

  SELECT id, status, max_entries, metadata
  INTO v_inv
  FROM public.invitations
  WHERE public_token = v_clean_token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation introuvable.';
  END IF;

  IF v_inv.status = 'revoked' THEN
    RAISE EXCEPTION 'Cette invitation a été révoquée.';
  END IF;

  v_max_entries := GREATEST(1, COALESCE(v_inv.max_entries, 1));
  v_meta := COALESCE(v_inv.metadata, '{}'::jsonb);

  v_clean_drinks := ARRAY(
    SELECT left(btrim(d), 80)
    FROM unnest(COALESCE(p_selected_drinks, ARRAY[]::text[])) AS d
    WHERE length(btrim(d)) > 0
    LIMIT 20
  );

  v_meta := jsonb_set(v_meta, '{guestRespondedAt}', to_jsonb(now()), true);

  IF p_attending_count IS NOT NULL THEN
    IF p_rsvp_status = 'declined' THEN
      v_clamped_count := 0;
    ELSE
      v_clamped_count := GREATEST(1, LEAST(v_max_entries, p_attending_count));
    END IF;
    v_meta := jsonb_set(v_meta, '{attendingCount}', to_jsonb(v_clamped_count), true);
  END IF;

  IF p_companion_names IS NOT NULL THEN
    v_clean_companions := ARRAY(
      SELECT left(btrim(c), 120)
      FROM unnest(p_companion_names) AS c
      WHERE length(btrim(c)) > 0
      LIMIT 10
    );
    v_meta := jsonb_set(v_meta, '{companionNames}', to_jsonb(v_clean_companions), true);
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'invitations'
      AND column_name = 'selected_drinks'
      AND data_type = 'jsonb'
  ) THEN
    EXECUTE 'UPDATE public.invitations SET rsvp_status = $1, selected_drinks = $2, metadata = $3, updated_at = now() WHERE id = $4'
      USING p_rsvp_status, to_jsonb(COALESCE(v_clean_drinks, ARRAY[]::text[])), v_meta, v_inv.id;
  ELSE
    EXECUTE 'UPDATE public.invitations SET rsvp_status = $1, selected_drinks = $2, metadata = $3, updated_at = now() WHERE id = $4'
      USING p_rsvp_status, COALESCE(v_clean_drinks, ARRAY[]::text[]), v_meta, v_inv.id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'rsvp_status', p_rsvp_status);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_rsvp_and_drinks(text, text, text[], integer, text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_rsvp_and_drinks(text, text, text[], integer, text[]) TO anon, authenticated;

-- 5) RPC publique sécurisée : dépôt d'un message dans le livre d'or depuis le téléphone d'un invité
CREATE OR REPLACE FUNCTION public.submit_public_guestbook_message(
  p_token text,
  p_author_name text,
  p_message text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_token text := NULLIF(btrim(p_token), '');
  v_inv record;
  v_author text;
  v_msg text;
BEGIN
  IF v_clean_token IS NULL OR length(v_clean_token) < 12 THEN
    RAISE EXCEPTION 'Jeton d''invitation public invalide.';
  END IF;

  v_msg := left(btrim(COALESCE(p_message, '')), 600);
  IF length(v_msg) < 2 THEN
    RAISE EXCEPTION 'Message trop court.';
  END IF;

  SELECT id, event_id, guest_name, status
  INTO v_inv
  FROM public.invitations
  WHERE public_token = v_clean_token
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation introuvable.';
  END IF;

  IF v_inv.status = 'revoked' THEN
    RAISE EXCEPTION 'Cette invitation a été révoquée.';
  END IF;

  v_author := COALESCE(NULLIF(left(btrim(COALESCE(p_author_name, '')), 120), ''), v_inv.guest_name);

  BEGIN
    INSERT INTO public.guestbook_messages (event_id, invitation_id, author_name, message, moderation_status)
    VALUES (v_inv.event_id, v_inv.id, v_author, v_msg, 'visible');
  EXCEPTION WHEN check_violation THEN
    INSERT INTO public.guestbook_messages (event_id, invitation_id, author_name, message, moderation_status)
    VALUES (v_inv.event_id, v_inv.id, v_author, v_msg, 'approved');
  END;

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_guestbook_message(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_guestbook_message(text, text, text) TO anon, authenticated;

-- 6) RPC publique sécurisée : lecture d'une invitation ou d'un événement public par slug (/invitation/:slug)
-- Ne révèle jamais la liste des invités privés, les profils staff, ni les journaux d'audit/scan.
CREATE OR REPLACE FUNCTION public.get_public_invitation_by_slug(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_slug text := NULLIF(btrim(p_slug), '');
  v_by_token jsonb;
  v_ev record;
  v_program jsonb := '[]'::jsonb;
  v_drinks jsonb := '[]'::jsonb;
BEGIN
  IF v_clean_slug IS NULL OR length(v_clean_slug) < 3 THEN
    RETURN NULL;
  END IF;

  IF length(v_clean_slug) >= 12 THEN
    v_by_token := public.get_public_invitation_by_token(v_clean_slug);
    IF v_by_token IS NOT NULL THEN
      RETURN v_by_token;
    END IF;
  END IF;

  SELECT e.*
  INTO v_ev
  FROM public.events e
  WHERE lower(e.public_slug) = lower(v_clean_slug)
    AND COALESCE(e.status, 'draft') <> 'archived'
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'title', p.title,
        'description', p.description,
        'sort_order', p.sort_order,
        'starts_at', p.starts_at
      )
      ORDER BY p.sort_order ASC
    ),
    '[]'::jsonb
  )
  INTO v_program
  FROM (
    SELECT id, title, description, sort_order, starts_at
    FROM public.program_items
    WHERE event_id = v_ev.id
    ORDER BY sort_order ASC
    LIMIT 20
  ) p;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', d.id,
        'label', d.name,
        'category', CASE
          WHEN lower(COALESCE(d.category, 'soft')) IN ('alcohol', 'alcoholic') THEN 'alcohol'
          ELSE 'soft'
        END,
        'is_available', d.is_available
      )
      ORDER BY d.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_drinks
  FROM (
    SELECT id, name, category, is_available
    FROM public.drink_options
    WHERE event_id = v_ev.id
      AND is_available = true
    ORDER BY name ASC
    LIMIT 40
  ) d;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_ev.id,
      'owner_uid', v_ev.owner_uid,
      'public_slug', v_ev.public_slug,
      'name', v_ev.name,
      'event_type', v_ev.event_type,
      'starts_at', v_ev.starts_at,
      'venue_name', v_ev.venue_name,
      'theme_key', v_ev.theme_key,
      'cover_image_path', v_ev.cover_image_path,
      'cover_image_url', v_ev.cover_image_url,
      'background_music_path', v_ev.background_music_path,
      'background_music_url', v_ev.background_music_url,
      'background_music_title', v_ev.background_music_title,
      'design_config', COALESCE(v_ev.design_config, '{}'::jsonb),
      'invitation_config', COALESCE(v_ev.invitation_config, '{}'::jsonb)
    ),
    'invitation', NULL,
    'table_name', '',
    'companion_names', '[]'::jsonb,
    'program_snapshot', v_program,
    'drinks_snapshot', v_drinks
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_invitation_by_slug(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_invitation_by_slug(text) TO anon, authenticated;

-- 7) RPC Open Graph unifiée (token d'invitation, UUID événement ou public_slug d'événement)
CREATE OR REPLACE FUNCTION public.get_public_invitation_og(
  p_token text DEFAULT NULL,
  p_event_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv record;
  v_ev record;
  v_table_name text;
  v_clean_token text := NULLIF(btrim(p_token), '');
  v_target_event_id uuid := p_event_id;
  v_inv_uuid uuid;
BEGIN
  IF v_clean_token IS NOT NULL THEN
    BEGIN
      v_inv_uuid := v_clean_token::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      v_inv_uuid := NULL;
    END;

    SELECT
      i.id,
      i.event_id,
      i.public_token,
      i.guest_name,
      i.max_entries,
      i.status,
      i.seating_table_id,
      i.metadata
    INTO v_inv
    FROM public.invitations i
    WHERE i.public_token = v_clean_token
       OR (v_inv_uuid IS NOT NULL AND i.id = v_inv_uuid)
    LIMIT 1;

    IF FOUND THEN
      v_target_event_id := v_inv.event_id;
    ELSIF v_inv_uuid IS NOT NULL AND v_target_event_id IS NULL THEN
      v_target_event_id := v_inv_uuid;
    ELSIF v_target_event_id IS NULL THEN
      SELECT e.id INTO v_target_event_id
      FROM public.events e
      WHERE lower(e.public_slug) = lower(v_clean_token)
        AND COALESCE(e.status, 'draft') <> 'archived'
      LIMIT 1;
    END IF;
  END IF;

  IF v_target_event_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT
    e.id,
    e.public_slug,
    e.name,
    e.event_type,
    e.starts_at,
    e.venue_name,
    e.cover_image_url,
    e.cover_image_path,
    e.invitation_config,
    e.updated_at
  INTO v_ev
  FROM public.events e
  WHERE e.id = v_target_event_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_inv.seating_table_id IS NOT NULL THEN
    SELECT st.name INTO v_table_name
    FROM public.seating_tables st
    WHERE st.id = v_inv.seating_table_id
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_ev.id,
      'public_slug', v_ev.public_slug,
      'name', v_ev.name,
      'event_type', v_ev.event_type,
      'starts_at', v_ev.starts_at,
      'venue_name', v_ev.venue_name,
      'cover_image_url', v_ev.cover_image_url,
      'cover_image_path', v_ev.cover_image_path,
      'updated_at', v_ev.updated_at,
      'invitation_config', COALESCE(v_ev.invitation_config, '{}'::jsonb)
    ),
    'invitation', CASE WHEN v_inv.id IS NOT NULL THEN jsonb_build_object(
      'id', v_inv.id,
      'public_token', v_inv.public_token,
      'guest_name', v_inv.guest_name,
      'max_entries', v_inv.max_entries,
      'status', v_inv.status,
      'table_name', COALESCE(v_table_name, v_inv.metadata->>'tableName', '')
    ) ELSE NULL END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_invitation_og(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_invitation_og(text, uuid) TO anon, authenticated;
