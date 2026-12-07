import {
  buildSupabaseEventUpdatePatch,
  resolveEventCustomColorsFromRow,
} from '../src/services/eventPatchUtils.ts';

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

// 1. Cas critique : primary_color et secondary_color présents en base, design_config.customColors vide ({}),
// et enregistrement avec customColors: {} (état par défaut sans modification couleur)
{
  const existingRow = {
    id: 'evt-1',
    primary_color: '#C9933B',
    secondary_color: '#EAE5DF',
    design_config: {
      ornamentStyle: 'floral_line',
      photoLayout: 'editorial_grid',
      storyPhoto: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      galleryPhotos: ['https://res.cloudinary.com/demo/image/upload/g1.jpg'],
      customColors: {},
      preservedExtraKey: 'keep-me',
    },
    invitation_config: {
      venueCity: 'Kinshasa',
      introText: 'Ancien texte',
    },
  };

  const hydratedColors = resolveEventCustomColorsFromRow(existingRow);
  assertEqual(
    hydratedColors,
    { accentColor: '#C9933B', cardBg: '#EAE5DF' },
    'Hydratation customColors depuis primary_color/secondary_color quand design_config.customColors est {}',
  );

  const patch = buildSupabaseEventUpdatePatch(existingRow, {
    customColors: {},
    introText: 'Nouveau texte d’intro',
  });

  assertTrue(!('primary_color' in patch), 'primary_color absent du patch si customColors = {}');
  assertTrue(!('secondary_color' in patch), 'secondary_color absent du patch si customColors = {}');
  assertTrue(!('design_config' in patch), 'design_config non altéré si customColors = {}');
  assertEqual(
    (patch.invitation_config as Record<string, unknown>).venueCity,
    'Kinshasa',
    'invitation_config.venueCity conservé lors d’une mise à jour partielle',
  );
  assertEqual(
    (patch.invitation_config as Record<string, unknown>).introText,
    'Nouveau texte d’intro',
    'invitation_config.introText mis à jour',
  );
}

// 2. Cas mise à jour partielle sans customColors (ex. depuis EventsPage)
{
  const existingRow = {
    id: 'evt-2',
    primary_color: '#B8862D',
    secondary_color: '#F5F0E6',
    design_config: {
      ornamentStyle: 'minimal_gold',
      photoLayout: 'full_bleed',
      storyPhoto: 'https://res.cloudinary.com/demo/image/upload/story.jpg',
      customColors: {
        accentColor: '#B8862D',
        cardBg: '#F5F0E6',
        textColor: '#2A211B',
        buttonColor: '#8B6532',
      },
      extraMeta: 42,
    },
    invitation_config: {
      venueCity: 'Lubumbashi',
      storyText: 'Notre histoire intacte',
    },
  };

  const patch = buildSupabaseEventUpdatePatch(existingRow, {
    title: 'Gala Cayo 2026',
    venueAddress: '14 Avenue des Cliniques',
  });

  assertTrue(!('primary_color' in patch), 'primary_color conservé (absent du patch EventsPage)');
  assertTrue(!('secondary_color' in patch), 'secondary_color conservé (absent du patch EventsPage)');
  assertTrue(!('design_config' in patch), 'design_config non envoyé si non modifié');
  assertEqual(patch.name, 'Gala Cayo 2026', 'Titre mis à jour');
  assertEqual(patch.venue_address, '14 Avenue des Cliniques', 'venue_address mis à jour');
}

// 3. Cas modification explicite d'une seule couleur (mise à jour partielle des couleurs)
{
  const existingRow = {
    id: 'evt-3',
    primary_color: '#C9933B',
    secondary_color: '#EAE5DF',
    design_config: {
      ornamentStyle: 'heart_dots',
      photoLayout: 'arch_carousel',
      customColors: {
        accentColor: '#C9933B',
        cardBg: '#EAE5DF',
      },
      customTag: 'v1',
    },
    invitation_config: {},
  };

  const patch = buildSupabaseEventUpdatePatch(existingRow, {
    customColors: { textColor: '#1F1A17' },
  });

  assertTrue(!('primary_color' in patch), 'primary_color non réinitialisé à null');
  assertTrue(!('secondary_color' in patch), 'secondary_color non réinitialisé à null');
  const nextDesign = patch.design_config as Record<string, unknown>;
  assertEqual(nextDesign.ornamentStyle, 'heart_dots', 'ornamentStyle préservé');
  assertEqual(nextDesign.customTag, 'v1', 'clé personnalisée de design_config préservée');
  assertEqual(
    nextDesign.customColors,
    { accentColor: '#C9933B', cardBg: '#EAE5DF', textColor: '#1F1A17' },
    'couleurs fusionnées sans perte',
  );
}

// 4. Cas modification explicite de primary_color et secondary_color
{
  const existingRow = {
    id: 'evt-4',
    primary_color: '#C9933B',
    secondary_color: '#EAE5DF',
    design_config: {
      ornamentStyle: 'geometric_crest',
      photoLayout: 'arch_carousel',
      storyPhoto: 'https://res.cloudinary.com/demo/image/upload/s.jpg',
    },
    invitation_config: {},
  };

  const patch = buildSupabaseEventUpdatePatch(existingRow, {
    customColors: { accentColor: '#6B35C4', cardBg: '#F4F1F8' },
  });

  assertEqual(patch.primary_color, '#6B35C4', 'primary_color mis à jour explicitement');
  assertEqual(patch.secondary_color, '#F4F1F8', 'secondary_color mis à jour explicitement');
  const nextDesign = patch.design_config as Record<string, unknown>;
  assertEqual(nextDesign.ornamentStyle, 'geometric_crest', 'ornamentStyle conservé');
  assertEqual(
    nextDesign.storyPhoto,
    'https://res.cloudinary.com/demo/image/upload/s.jpg',
    'storyPhoto conservé intact',
  );
}

// 5. Cas réinitialisation explicite demandée par l'utilisateur (resetCustomColors: true)
{
  const existingRow = {
    id: 'evt-5',
    primary_color: '#6B35C4',
    secondary_color: '#F4F1F8',
    design_config: {
      ornamentStyle: 'floral_line',
      photoLayout: 'editorial_grid',
      customColors: { accentColor: '#6B35C4', cardBg: '#F4F1F8' },
      preservedKey: true,
    },
    invitation_config: {},
  };

  const patch = buildSupabaseEventUpdatePatch(existingRow, {
    resetCustomColors: true,
  });

  assertEqual(patch.primary_color, null, 'primary_color réinitialisé à null uniquement sur demande explicite');
  assertEqual(patch.secondary_color, null, 'secondary_color réinitialisé à null uniquement sur demande explicite');
  const nextDesign = patch.design_config as Record<string, unknown>;
  assertEqual(nextDesign.customColors, {}, 'design_config.customColors réinitialisé');
  assertEqual(nextDesign.ornamentStyle, 'floral_line', 'autres clés design_config préservées');
  assertEqual(nextDesign.preservedKey, true, 'clé arbitraire design_config préservée');
}

console.log('ALL_COLOR_PRESERVATION_TESTS_PASSED (5/5 scenarios)');
