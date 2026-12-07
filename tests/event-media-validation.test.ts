import {
  buildEventAudioObjectPath,
  buildEventMediaObjectPath,
  buildSupabaseEventDuplicatePayload,
  buildSupabaseEventUpdatePatch,
  EventMediaOperationError,
  executeEventMediaOperation,
  isEventAudioStoragePathForEvent,
  isEventMediaStoragePathForEvent,
  isLegacyCloudinaryUrl,
  isValidEventUuid,
  MAX_AUDIO_FILE_BYTES,
  MAX_UPLOAD_FILE_BYTES,
  parseEventAudioStoragePath,
  parseEventMediaStoragePath,
  sanitizeCardOpacity,
  sanitizeEventMusicUrl,
  sanitizeEventPhotoReference,
  validateAudioFileBeforeUpload,
  validateImageFileBeforeUpload,
} from '../src/services/eventPatchUtils.ts';

const EVENT_A = '11111111-1111-4111-8111-111111111111';
const EVENT_B = '22222222-2222-4222-8222-222222222222';

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === 'object') {
    return Object.keys(value as Record<string, unknown>)
      .sort()
      .reduce<Record<string, unknown>>((acc, key) => {
        acc[key] = canonicalize((value as Record<string, unknown>)[key]);
        return acc;
      }, {});
  }
  return value;
}

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  const a = JSON.stringify(canonicalize(actual));
  const e = JSON.stringify(canonicalize(expected));
  if (a !== e) {
    throw new Error(`ECHEC [${label}]: attendu ${e}, reçu ${a}`);
  }
}

function assertTrue(condition: boolean, label: string): void {
  if (!condition) {
    throw new Error(`ECHEC [${label}]: condition fausse`);
  }
}

function assertThrows(fn: () => unknown, label: string): void {
  let threw = false;
  try {
    fn();
  } catch {
    threw = true;
  }
  if (!threw) {
    throw new Error(`ECHEC [${label}]: une exception était attendue`);
  }
}

async function runTests(): Promise<void> {
  // 1. Validation MIME & taille
  assertEqual(
    validateImageFileBeforeUpload({ type: 'image/jpeg', size: 1024 }),
    'image/jpeg',
    'Accepte image/jpeg',
  );
  assertEqual(
    validateImageFileBeforeUpload({ type: 'image/jpg', size: 1024 }),
    'image/jpeg',
    'Normalise image/jpg en image/jpeg',
  );
  assertEqual(
    validateImageFileBeforeUpload({ type: '', name: 'couple.webp', size: 1024 }),
    'image/webp',
    'Infère image/webp si MIME vide',
  );
  validateImageFileBeforeUpload({ type: 'image/png', size: 100 });
  validateImageFileBeforeUpload({ type: 'image/webp', size: MAX_UPLOAD_FILE_BYTES });
  validateImageFileBeforeUpload({ type: 'image/gif', size: 4096 });

  assertThrows(
    () => validateImageFileBeforeUpload({ type: 'image/avif', size: 2048 }),
    'Rejet MIME image/avif',
  );
  assertThrows(
    () => validateImageFileBeforeUpload({ type: 'image/svg+xml', size: 2048 }),
    'Rejet MIME image/svg+xml',
  );
  assertThrows(
    () => validateImageFileBeforeUpload({ type: 'image/jpeg', size: 99 }),
    'Rejet fichier < 100 octets',
  );
  assertThrows(
    () => validateImageFileBeforeUpload({ type: 'image/png', size: MAX_UPLOAD_FILE_BYTES + 1 }),
    'Rejet fichier > 10 Mo',
  );

  // 2. Construction & parsing strict des chemins Storage {event_id}/{category}/{uuid}.{ext}
  assertTrue(isValidEventUuid(EVENT_A), 'EVENT_A UUID valide');
  assertTrue(!isValidEventUuid('evt-1'), 'ID court non-UUID rejeté');

  const builtCover = buildEventMediaObjectPath(EVENT_A, 'cover', 'image/jpeg');
  assertTrue(
    isEventMediaStoragePathForEvent(builtCover, EVENT_A, 'cover'),
    'Chemin cover généré valide pour EVENT_A',
  );
  assertTrue(
    !isEventMediaStoragePathForEvent(builtCover, EVENT_A, 'background'),
    'Chemin cover rejeté si catégorie attendue background',
  );
  assertTrue(
    !isEventMediaStoragePathForEvent(builtCover, EVENT_B, 'cover'),
    'Chemin EVENT_A rejeté pour EVENT_B',
  );

  const parsedCover = parseEventMediaStoragePath(builtCover);
  assertTrue(parsedCover !== null, 'parseEventMediaStoragePath réussit');
  assertEqual(parsedCover?.eventId, EVENT_A, 'eventId extrait');
  assertEqual(parsedCover?.category, 'cover', 'catégorie extraite');

  assertThrows(
    () => buildEventMediaObjectPath('not-a-uuid', 'cover', 'image/png'),
    'buildEventMediaObjectPath rejette UUID invalide',
  );
  assertThrows(
    () => buildEventMediaObjectPath(EVENT_A, 'carousel', 'image/avif'),
    'buildEventMediaObjectPath rejette MIME non autorisé',
  );

  const invalidPaths = [
    `events/${EVENT_A}/cover/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
    `drafts/${EVENT_A}/cover/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
    `${EVENT_A}/cover/../secret/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
    `${EVENT_A}/unknown/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
    `/${EVENT_A}/cover/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg`,
    `${EVENT_A}/cover/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg?token=1`,
    `${EVENT_A}/cover/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.svg`,
  ];
  for (const p of invalidPaths) {
    assertEqual(parseEventMediaStoragePath(p), null, `Chemin invalide rejeté: ${p}`);
  }

  // 3. Sécurité des origines & rétrocompatibilité Cloudinary HTTPS uniquement
  const cloudinaryUrl = 'https://res.cloudinary.com/cayo/image/upload/v1/demo.jpg';
  assertTrue(isLegacyCloudinaryUrl(cloudinaryUrl), 'Cloudinary HTTPS accepté');
  assertTrue(
    !isLegacyCloudinaryUrl('http://res.cloudinary.com/cayo/image/upload/v1/demo.jpg'),
    'Cloudinary HTTP non sécurisé rejeté',
  );
  assertTrue(
    !isLegacyCloudinaryUrl('https://evil.example/image.jpg'),
    'Origine externe arbitraire rejetée',
  );
  assertTrue(!isLegacyCloudinaryUrl('data:image/png;base64,AAAA'), 'Data URI rejeté');

  const validBgPath = `${EVENT_A}/background/33333333-3333-4333-8333-333333333333.webp`;
  const validCarouselPath = `${EVENT_A}/carousel/44444444-4444-4444-8444-444444444444.png`;
  const foreignBgPath = `${EVENT_B}/background/55555555-5555-4555-8555-555555555555.webp`;

  assertEqual(
    sanitizeEventPhotoReference(validBgPath, { eventId: EVENT_A, expectedCategory: 'background' }),
    validBgPath,
    'sanitizeEventPhotoReference conserve chemin background valide',
  );
  assertEqual(
    sanitizeEventPhotoReference(validBgPath, { eventId: EVENT_A, expectedCategory: 'cover' }),
    '',
    'sanitizeEventPhotoReference rejette mauvaise catégorie',
  );
  assertEqual(
    sanitizeEventPhotoReference(foreignBgPath, { eventId: EVENT_A, expectedCategory: 'background' }),
    '',
    'sanitizeEventPhotoReference rejette chemin d’un autre événement',
  );
  assertEqual(
    sanitizeEventPhotoReference('https://evil.example/x.png', {
      eventId: EVENT_A,
      expectedCategory: 'cover',
    }),
    '',
    'sanitizeEventPhotoReference rejette URL externe non-Cloudinary',
  );
  assertTrue(
    sanitizeEventPhotoReference(cloudinaryUrl, {
      eventId: EVENT_A,
      expectedCategory: 'cover',
    }).startsWith('https://res.cloudinary.com/'),
    'sanitizeEventPhotoReference conserve URL Cloudinary legacy',
  );

  // 4. Patch Supabase Event avec backgroundImagePath + préservation design_config
  {
    const existingRow = {
      id: EVENT_A,
      design_config: {
        ornamentStyle: 'minimal_gold',
        photoLayout: 'editorial_grid',
        customFlag: 'keep',
      },
      invitation_config: {},
    };
    const patch = buildSupabaseEventUpdatePatch(existingRow, {
      coverPhoto: builtCover,
      backgroundImagePath: validBgPath,
      galleryPhotos: [validCarouselPath, foreignBgPath, 'https://evil.example/x.jpg', cloudinaryUrl],
    });
    assertEqual(patch.cover_image_path, builtCover, 'cover_image_path enregistré');
    const nextDesign = patch.design_config as Record<string, unknown>;
    assertEqual(nextDesign.backgroundImagePath, validBgPath, 'backgroundImagePath enregistré');
    assertEqual(nextDesign.ornamentStyle, 'minimal_gold', 'ornamentStyle conservé');
    assertEqual(nextDesign.customFlag, 'keep', 'clé personnalisée design_config conservée');
    assertEqual(
      (nextDesign.galleryPhotos as string[]).length,
      2,
      'galleryPhotos filtre chemins étrangers et URLs non autorisées tout en gardant Storage + Cloudinary legacy',
    );
    assertEqual(
      (nextDesign.galleryPhotos as string[])[0],
      validCarouselPath,
      'galleryPhotos[0] chemin carousel valide',
    );
  }

  // 5. Duplication d'événement : aucun fichier Storage de l'événement original ne doit être référencé
  {
    const srcRow = {
      id: EVENT_A,
      organization_id: 'org-1',
      name: 'Mariage Royal',
      event_type: 'WEDDING',
      starts_at: '2026-08-15T14:00:00.000Z',
      venue_name: 'Hôtel Fleuve Congo',
      venue_address: 'Kinshasa',
      cover_image_path: builtCover,
      logo_image_path: `${EVENT_A}/cover/66666666-6666-4666-8666-666666666666.png`,
      theme_key: 'royal_ivory',
      primary_color: '#C9933B',
      secondary_color: '#F7F3EB',
      design_config: {
        ornamentStyle: 'floral_line',
        photoLayout: 'arch_carousel',
        customColors: { accentColor: '#C9933B', cardBg: '#F7F3EB' },
        backgroundImagePath: validBgPath,
        storyPhoto: `${EVENT_A}/story/77777777-7777-4777-8777-777777777777.jpg`,
        galleryPhotos: [validCarouselPath, cloudinaryUrl],
      },
      invitation_config: {
        coupleNames: 'Amina & Yann',
        introText: 'Bienvenue',
      },
      settings: {
        requirePin: true,
      },
    };

    const dup = buildSupabaseEventDuplicatePayload(srcRow, 'uid-2', 'mariage-royal-copie');
    assertEqual(dup.name, 'Mariage Royal (Copie)', 'Titre dupliqué');
    assertEqual(dup.status, 'draft', 'Statut dupliqué en brouillon');
    assertEqual(dup.cover_image_path, null, 'cover_image_path Storage strippé lors de la duplication');
    assertEqual(dup.logo_image_path, null, 'logo_image_path Storage strippé lors de la duplication');
    assertEqual(dup.primary_color, '#C9933B', 'primary_color conservé');
    assertEqual(dup.secondary_color, '#F7F3EB', 'secondary_color conservé');

    const dupDesign = dup.design_config as Record<string, unknown>;
    assertEqual(dupDesign.backgroundImagePath, '', 'backgroundImagePath Storage strippé');
    assertEqual(dupDesign.storyPhoto, '', 'storyPhoto Storage strippé');
    assertEqual(
      (dupDesign.galleryPhotos as string[]).length,
      1,
      'galleryPhotos Storage strippé, Cloudinary legacy conservé',
    );
    assertTrue(
      !(dupDesign.galleryPhotos as string[])[0].includes(EVENT_A),
      'Aucune référence au dossier Storage original dans galleryPhotos',
    );
    assertEqual(dupDesign.ornamentStyle, 'floral_line', 'ornamentStyle conservé');
    assertEqual(
      (dup.invitation_config as Record<string, unknown>).coupleNames,
      'Amina & Yann',
      'invitation_config conservé',
    );
    assertEqual((dup.settings as Record<string, unknown>).requirePin, true, 'settings conservé');
  }

  // 6A. Compensation : échec d'upload au milieu du lot -> suppression du 1er fichier, pas de persist, anciens intacts
  {
    const removedBatches: string[][] = [];
    let persistCalled = false;
    const p1 = `${EVENT_A}/carousel/88888888-8888-4888-8888-888888888888.jpg`;
    const oldCover = `${EVENT_A}/cover/99999999-9999-4999-8999-999999999999.jpg`;

    let caught: unknown = null;
    try {
      await executeEventMediaOperation({
        eventId: EVENT_A,
        uploadItems: [1, 2, 3],
        uploadFile: async (item) => {
          if (item === 1) return { path: p1, category: 'carousel' };
          throw new Error('Erreur réseau sur le 2e fichier');
        },
        persist: async () => {
          persistCalled = true;
          return true;
        },
        pathsToDeleteAfterPersist: [oldCover],
        removePaths: async (paths) => {
          removedBatches.push(paths);
          return { deleted: paths, failed: [] };
        },
      });
    } catch (err) {
      caught = err;
    }

    assertTrue(caught instanceof EventMediaOperationError, 'Exception EventMediaOperationError levée');
    const opErr = caught as EventMediaOperationError;
    assertEqual(opErr.stage, 'upload', 'Stage = upload');
    assertEqual(opErr.compensatedPaths, [p1], '1er fichier compensé/supprimé');
    assertEqual(opErr.failedCompensationPaths, [], 'Aucune compensation échouée');
    assertTrue(!persistCalled, 'persist non appelé après échec upload');
    assertEqual(removedBatches, [[p1]], 'Ancien fichier non supprimé lors d’un échec upload');
  }

  // 6B. Compensation : persist() échoue après uploads réussis -> tous les nouveaux fichiers supprimés, anciens intacts
  {
    const removedBatches: string[][] = [];
    const p1 = `${EVENT_A}/cover/aaaaaaaa-1111-4111-8111-111111111111.jpg`;
    const p2 = `${EVENT_A}/background/bbbbbbbb-2222-4222-8222-222222222222.png`;
    const oldCover = `${EVENT_A}/cover/cccccccc-3333-4333-8333-333333333333.jpg`;

    let caught: unknown = null;
    try {
      await executeEventMediaOperation({
        eventId: EVENT_A,
        uploadItems: ['cover', 'bg'],
        uploadFile: async (item) =>
          item === 'cover'
            ? { path: p1, category: 'cover' }
            : { path: p2, category: 'background' },
        persist: async () => {
          throw new Error('RLS updateEvent refusé');
        },
        pathsToDeleteAfterPersist: [oldCover],
        removePaths: async (paths) => {
          removedBatches.push(paths);
          return { deleted: paths, failed: [] };
        },
      });
    } catch (err) {
      caught = err;
    }

    assertTrue(caught instanceof EventMediaOperationError, 'EventMediaOperationError sur échec persist');
    const opErr = caught as EventMediaOperationError;
    assertEqual(opErr.stage, 'persist', 'Stage = persist');
    assertEqual(opErr.compensatedPaths, [p1, p2], 'Tous les nouveaux fichiers compensés');
    assertEqual(removedBatches, [[p1, p2]], 'oldCover protégé car persist a échoué');
  }

  // 6C. Compensation : la suppression compensatoire échoue partiellement -> erreur explicite + chemins conservés
  {
    const p1 = `${EVENT_A}/cover/dddddddd-4444-4444-8444-444444444444.jpg`;
    let caught: unknown = null;
    try {
      await executeEventMediaOperation({
        eventId: EVENT_A,
        uploadItems: ['cover'],
        uploadFile: async () => ({ path: p1, category: 'cover' }),
        persist: async () => {
          throw new Error('Timeout PostgreSQL');
        },
        removePaths: async () => ({
          deleted: [],
          failed: [{ path: p1, error: 'Storage 503' }],
        }),
      });
    } catch (err) {
      caught = err;
    }

    assertTrue(caught instanceof EventMediaOperationError, 'EventMediaOperationError sur échec compensation');
    const opErr = caught as EventMediaOperationError;
    assertEqual(opErr.failedCompensationPaths, [p1], 'Chemin orphelin exposé dans failedCompensationPaths');
    assertTrue(
      opErr.message.includes(p1),
      'Message explicite mentionnant le chemin non supprimé pour nettoyage ultérieur',
    );
  }

  // 6D. Succès persist() -> anciens fichiers supprimés APRES persist(), chemins étrangers/nouveaux ignorés, échec nettoyage ancien non bloquant
  {
    const callOrder: string[] = [];
    const newPath = `${EVENT_A}/cover/eeeeeeee-5555-4555-8555-555555555555.jpg`;
    const oldValid = `${EVENT_A}/cover/ffffffff-6666-4666-8666-666666666666.jpg`;
    const oldForeign = `${EVENT_B}/cover/00000000-7777-4777-8777-777777777777.jpg`;
    let deletedInput: string[] = [];

    const result = await executeEventMediaOperation({
      eventId: EVENT_A,
      uploadItems: ['cover'],
      uploadFile: async () => {
        callOrder.push('upload');
        return { path: newPath, category: 'cover' };
      },
      persist: async (uploaded) => {
        callOrder.push('persist');
        assertEqual(uploaded.length, 1, '1 fichier transmis à persist');
        return { id: EVENT_A, coverPhoto: uploaded[0].path };
      },
      pathsToDeleteAfterPersist: [oldValid, oldForeign, newPath, cloudinaryUrl],
      removePaths: async (paths) => {
        callOrder.push('removeOld');
        deletedInput = paths;
        return {
          deleted: [],
          failed: [{ path: oldValid, error: 'Temporaire' }],
        };
      },
    });

    assertEqual(callOrder, ['upload', 'persist', 'removeOld'], 'Ordre strict upload -> persist -> removeOld');
    assertEqual(deletedInput, [oldValid], 'Seul oldValid éligible à la suppression');
    assertEqual(result.persistResult.coverPhoto, newPath, 'Résultat persist retourné malgré échec cleanup ancien');
    assertEqual(result.failedOldCleanup.length, 1, 'failedOldCleanup renseigné sans bloquer le succès DB');
  }

  // 7. Opacité des cartes (clamping, mise à jour partielle et duplication)
  {
    assertEqual(sanitizeCardOpacity(0.72), 0.72, 'Opacité 0.72 conservée');
    assertEqual(sanitizeCardOpacity(0.1), 0.25, 'Opacité trop basse bornée à 0.25');
    assertEqual(sanitizeCardOpacity(1.4), 1, 'Opacité > 1 bornée à 1');
    assertEqual(sanitizeCardOpacity(undefined), undefined, 'Opacité absente ignorée');

    const patchOpacity = buildSupabaseEventUpdatePatch(
      { id: EVENT_A, design_config: { ornamentStyle: 'heart_dots' }, invitation_config: {} },
      { cardOpacity: 0.65 },
    );
    const opacityDesign = patchOpacity.design_config as Record<string, unknown>;
    assertEqual(opacityDesign.cardOpacity, 0.65, 'cardOpacity enregistré dans design_config');
    assertEqual(opacityDesign.ornamentStyle, 'heart_dots', 'Clés existantes préservées');
  }

  // 8. Musique de fond optionnelle (validation audio, URL sécurisée, patch BDD et duplication)
  {
    assertEqual(
      validateAudioFileBeforeUpload({ type: 'audio/mp3', size: 2048 }),
      'audio/mpeg',
      'Normalise audio/mp3 en audio/mpeg',
    );
    assertEqual(
      validateAudioFileBeforeUpload({ type: '', name: 'entree.m4a', size: 4096 }),
      'audio/mp4',
      'Infère audio/mp4 pour .m4a',
    );
    assertThrows(
      () => validateAudioFileBeforeUpload({ type: 'image/png', size: 2048 }),
      'Rejet MIME image pour fichier audio',
    );
    assertThrows(
      () => validateAudioFileBeforeUpload({ type: 'audio/mpeg', size: MAX_AUDIO_FILE_BYTES + 1 }),
      'Rejet audio > 15 Mo',
    );

    const builtAudio = buildEventAudioObjectPath(EVENT_A, 'audio/mpeg');
    assertTrue(
      isEventAudioStoragePathForEvent(builtAudio, EVENT_A),
      'Chemin audio généré valide pour EVENT_A',
    );
    assertTrue(
      !isEventAudioStoragePathForEvent(builtAudio, EVENT_B),
      'Chemin audio EVENT_A rejeté pour EVENT_B',
    );
    assertEqual(
      parseEventAudioStoragePath(`${EVENT_A}/audio/../secret.mp3`),
      null,
      'Traversal audio rejeté',
    );

    assertEqual(
      sanitizeEventMusicUrl('https://cdn.example.com/audio/marche.mp3'),
      'https://cdn.example.com/audio/marche.mp3',
      'URL audio HTTPS publique acceptée',
    );
    assertEqual(
      sanitizeEventMusicUrl('http://cdn.example.com/audio/marche.mp3'),
      '',
      'URL audio HTTP non sécurisée rejetée',
    );
    assertEqual(
      sanitizeEventMusicUrl('javascript:alert(1)'),
      '',
      'URL javascript: rejetée',
    );
    assertEqual(
      sanitizeEventMusicUrl('https://127.0.0.1/test.mp3'),
      '',
      'Hôte loopback rejeté',
    );

    // Omettre la musique laisse la mise à jour intacte (strictement optionnel)
    const patchWithoutMusic = buildSupabaseEventUpdatePatch(
      { id: EVENT_A, design_config: {}, invitation_config: { coupleNames: 'A & B' } },
      { coupleNames: 'A & B (Maj)' },
    );
    assertTrue(
      !('background_music_url' in patchWithoutMusic) &&
        !('background_music_path' in patchWithoutMusic),
      'Sans modification audio, aucune colonne audio imposée',
    );

    // Enregistrement et suppression de musique de fond
    const patchWithMusic = buildSupabaseEventUpdatePatch(
      { id: EVENT_A, design_config: {}, invitation_config: {} },
      {
        backgroundMusicPath: builtAudio,
        backgroundMusicUrl: 'https://cdn.example.com/music/theme.mp3',
        backgroundMusicTitle: 'Marche nuptiale',
      },
    );
    assertEqual(patchWithMusic.background_music_path, builtAudio, 'background_music_path défini');
    assertEqual(
      patchWithMusic.background_music_url,
      'https://cdn.example.com/music/theme.mp3',
      'background_music_url défini',
    );
    assertEqual(patchWithMusic.background_music_title, 'Marche nuptiale', 'background_music_title défini');
    const musicInvCfg = patchWithMusic.invitation_config as Record<string, unknown>;
    assertEqual(musicInvCfg.backgroundMusicPath, builtAudio, 'Miroir invitation_config.backgroundMusicPath');
    assertEqual(musicInvCfg.backgroundMusicTitle, 'Marche nuptiale', 'Miroir invitation_config.backgroundMusicTitle');

    const patchClearedMusic = buildSupabaseEventUpdatePatch(
      {
        id: EVENT_A,
        background_music_path: builtAudio,
        background_music_url: 'https://cdn.example.com/music/theme.mp3',
        background_music_title: 'Marche nuptiale',
        design_config: {},
        invitation_config: {},
      },
      { backgroundMusicPath: '', backgroundMusicUrl: '', backgroundMusicTitle: '' },
    );
    assertEqual(patchClearedMusic.background_music_path, null, 'background_music_path remis à null');
    assertEqual(patchClearedMusic.background_music_url, null, 'background_music_url remis à null');
    assertEqual(patchClearedMusic.background_music_title, null, 'background_music_title remis à null');

    // Duplication : strip du chemin Storage event-audio original
    const dupMusic = buildSupabaseEventDuplicatePayload(
      {
        id: EVENT_A,
        organization_id: 'org-1',
        name: 'Gala',
        background_music_path: builtAudio,
        background_music_url: `https://xyz.supabase.co/storage/v1/object/public/event-audio/${builtAudio}`,
        background_music_title: 'Intro',
        design_config: {},
        invitation_config: {
          backgroundMusicPath: builtAudio,
          backgroundMusicUrl: `https://xyz.supabase.co/storage/v1/object/public/event-audio/${builtAudio}`,
          backgroundMusicTitle: 'Intro',
        },
      },
      'uid-2',
      'gala-copie',
    );
    const dupInvCfg = dupMusic.invitation_config as Record<string, unknown>;
    assertTrue(!('backgroundMusicPath' in dupInvCfg), 'backgroundMusicPath strippé à la duplication');
    assertTrue(!('backgroundMusicUrl' in dupInvCfg), 'URL Storage event-audio strippée à la duplication');
  }

  console.log('ALL_EVENT_MEDIA_VALIDATION_TESTS_PASSED (8/8 suites)');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
