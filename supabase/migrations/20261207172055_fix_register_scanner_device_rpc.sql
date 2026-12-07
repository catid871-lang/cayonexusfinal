-- Synchronisation de register_scanner_device
-- Projet Supabase : hpmbyojbdhcfiohboafe
-- Migration déjà appliquée sur la base distante.
-- Ne pas réexécuter sur la production.

CREATE OR REPLACE FUNCTION public.register_scanner_device(
  p_device_label text,
  p_event_id uuid,
  p_expires_at timestamptz,
  p_user_uid uuid
)
RETURNS public.scanner_devices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth, app_private
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_device public.scanner_devices%rowtype;
  v_label text := left(btrim(coalesce(p_device_label, '')), 100);
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour enregistrer un appareil Smart Scan'
      USING errcode = '28000';
  END IF;

  IF NOT app_private.is_active_staff() THEN
    RAISE EXCEPTION 'Un compte du personnel actif est requis'
      USING errcode = '42501';
  END IF;

  IF p_event_id IS NULL OR NOT app_private.can_access_event(p_event_id) THEN
    RAISE EXCEPTION 'Accès refusé à cet événement'
      USING errcode = '42501';
  END IF;

  IF length(v_label) < 2 THEN
    RAISE EXCEPTION 'Le nom du terminal doit contenir au moins 2 caractères'
      USING errcode = '22023';
  END IF;

  IF p_user_uid IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Vous ne pouvez enregistrer un appareil que pour votre propre compte'
      USING errcode = '42501';
  END IF;

  IF p_expires_at IS NOT NULL AND
     (p_expires_at <= now() OR p_expires_at > now() + interval '30 days') THEN
    RAISE EXCEPTION 'La date d’expiration doit être future et ne pas dépasser 30 jours'
      USING errcode = '22023';
  END IF;

  SELECT d.*
    INTO v_device
  FROM public.scanner_devices d
  WHERE d.event_id = p_event_id
    AND d.user_uid = v_uid
    AND d.status = 'active'
    AND (d.expires_at IS NULL OR d.expires_at > now())
  ORDER BY d.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.scanner_devices
       SET device_label = v_label,
           updated_at = now()
     WHERE id = v_device.id
     RETURNING * INTO v_device;

    RETURN v_device;
  END IF;

  INSERT INTO public.scanner_devices (
    event_id,
    user_uid,
    device_label,
    status,
    expires_at,
    created_at,
    updated_at
  )
  VALUES (
    p_event_id,
    v_uid,
    v_label,
    'active',
    p_expires_at,
    now(),
    now()
  )
  RETURNING * INTO v_device;

  RETURN v_device;
END;
$function$;

REVOKE ALL ON FUNCTION
public.register_scanner_device(text, uuid, timestamptz, uuid)
FROM PUBLIC;

REVOKE ALL ON FUNCTION
public.register_scanner_device(text, uuid, timestamptz, uuid)
FROM anon;

GRANT EXECUTE ON FUNCTION
public.register_scanner_device(text, uuid, timestamptz, uuid)
TO authenticated;

NOTIFY pgrst, 'reload schema';
