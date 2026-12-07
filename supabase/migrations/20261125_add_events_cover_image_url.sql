-- 1) Ajoute la colonne cover_image_url sur public.events pour stocker l'URL absolue HTTPS
-- Supabase Storage de la photo de couverture (utilisée pour les aperçus Open Graph WhatsApp/Facebook).
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS cover_image_url text;

-- 2) Bucket PUBLIC dédié aux photos de couverture Open Graph (WhatsApp, Facebook, Twitter...)
-- Permet un accès direct public HTTPS (/storage/v1/object/public/event-covers/...) sans expiration.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-covers',
  'event-covers',
  true,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

DROP POLICY IF EXISTS "Public read access for event covers" ON storage.objects;
CREATE POLICY "Public read access for event covers"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'event-covers');

DROP POLICY IF EXISTS "Authenticated upload access for event covers" ON storage.objects;
CREATE POLICY "Authenticated upload access for event covers"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'event-covers');

DROP POLICY IF EXISTS "Authenticated update access for event covers" ON storage.objects;
CREATE POLICY "Authenticated update access for event covers"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'event-covers')
  WITH CHECK (bucket_id = 'event-covers');

DROP POLICY IF EXISTS "Authenticated delete access for event covers" ON storage.objects;
CREATE POLICY "Authenticated delete access for event covers"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'event-covers');

-- 3) Fonction RPC publique sécurisée (SECURITY DEFINER) pour que /api/og puisse lire
-- uniquement les métadonnées Open Graph d'une invitation ou d'un événement ciblé
-- sans exposer les tables privées en lecture libre à anon.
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
    END IF;
  END IF;

  IF v_target_event_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT
    e.id,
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
