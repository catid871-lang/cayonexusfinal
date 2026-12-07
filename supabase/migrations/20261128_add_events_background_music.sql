-- 1) Ajoute les colonnes optionnelles de musique de fond sur public.events.
-- Toutes sont NULL par défaut : la musique reste strictement facultative pour chaque événement/invitation.
ALTER TABLE public.events
  ADD COLUMN IF NOT EXISTS background_music_path text,
  ADD COLUMN IF NOT EXISTS background_music_url text,
  ADD COLUMN IF NOT EXISTS background_music_title text;

-- 2) Bucket PUBLIC dédié aux fichiers audio choisis par le responsable d'événement
-- Permet la lecture directe sans expiration lors de l'ouverture de l'invitation publique.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'event-audio',
  'event-audio',
  true,
  15728640,
  ARRAY[
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/aac',
    'audio/ogg',
    'audio/wav',
    'audio/x-wav',
    'audio/webm'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = true,
  file_size_limit = 15728640,
  allowed_mime_types = ARRAY[
    'audio/mpeg',
    'audio/mp3',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/aac',
    'audio/ogg',
    'audio/wav',
    'audio/x-wav',
    'audio/webm'
  ];

DROP POLICY IF EXISTS "Public read access for event audio" ON storage.objects;
CREATE POLICY "Public read access for event audio"
  ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'event-audio');

DROP POLICY IF EXISTS "Authenticated upload access for event audio" ON storage.objects;
CREATE POLICY "Authenticated upload access for event audio"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'event-audio');

DROP POLICY IF EXISTS "Authenticated update access for event audio" ON storage.objects;
CREATE POLICY "Authenticated update access for event audio"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'event-audio')
  WITH CHECK (bucket_id = 'event-audio');

DROP POLICY IF EXISTS "Authenticated delete access for event audio" ON storage.objects;
CREATE POLICY "Authenticated delete access for event audio"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'event-audio');
