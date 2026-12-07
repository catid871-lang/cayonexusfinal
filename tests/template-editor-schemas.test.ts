import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TEMPLATE_EDITOR_SCHEMAS,
  getTemplateEditorSchema,
} from '../src/components/invitation/templateEditorSchemas.ts';

function runTests() {
  const classic = getTemplateEditorSchema('classic_cayo');
  const prestige = getTemplateEditorSchema('prestige_wedding');
  const fallback = getTemplateEditorSchema(undefined);

  assert.equal(fallback, TEMPLATE_EDITOR_SCHEMAS.classic_cayo);
  assert.equal(classic.templateKey, 'classic_cayo');
  assert.equal(prestige.templateKey, 'prestige_wedding');

  // 1. Les deux modèles doivent proposer exactement les 7 onglets du studio avec des libellés propres au modèle
  assert.equal(classic.tabs.length, 7);
  assert.equal(prestige.tabs.length, 7);
  assert.notEqual(classic.tabs[1].label, prestige.tabs[1].label);
  assert.notEqual(classic.tabs[2].label, prestige.tabs[2].label);
  assert.notEqual(classic.tabs[6].label, prestige.tabs[6].label);

  // 2. Flags fonctionnels fidèles aux champs réellement rendus par chaque modèle
  assert.equal(classic.features.showFixedBackground, true);
  assert.equal(classic.features.showStoryText, true);
  assert.equal(classic.features.showProgramSteps, true);
  assert.equal(classic.features.showCustomStyleControls, true);
  assert.equal(classic.features.showDressCodeInWelcome, false);

  assert.equal(prestige.features.showFixedBackground, false);
  assert.equal(prestige.features.showStoryText, false);
  assert.equal(prestige.features.showProgramSteps, false);
  assert.equal(prestige.features.showCustomStyleControls, false);
  assert.equal(prestige.features.showDressCodeInWelcome, true);
  assert.ok((prestige.sections.style.fixedPaletteSwatches?.length ?? 0) >= 4);

  // 3. Vérifier que les mots exacts annoncés dans le studio existent réellement dans les renderers
  const prestigeRendererSource = [
    fs.readFileSync(
      path.resolve('src/components/invitation/prestige-wedding/PrestigeWeddingRenderer.tsx'),
      'utf8',
    ),
    fs.readFileSync(
      path.resolve('src/components/invitation/prestige-wedding/prestigeWeddingConfig.ts'),
      'utf8',
    ),
    fs.readFileSync(
      path.resolve('src/components/invitation/prestige-wedding/PrestigeCountdownBlock.tsx'),
      'utf8',
    ),
    fs.readFileSync(
      path.resolve('src/components/invitation/prestige-wedding/PrestigeGallerySection.tsx'),
      'utf8',
    ),
  ].join('\n');
  const classicRendererSource = fs.readFileSync(
    path.resolve('src/components/invitation/InvitationCardRenderer.tsx'),
    'utf8',
  );
  const studioSource = fs.readFileSync(
    path.resolve('src/pages/InvitationsPage.tsx'),
    'utf8',
  );

  const normalizeRenderedSource = (src: string) =>
    src.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

  const prestigeNormalized = normalizeRenderedSource(prestigeRendererSource);
  const classicNormalized = normalizeRenderedSource(classicRendererSource);

  for (const exactPhrase of [
    'Save the Date',
    'Nous nous marions',
    'Votre présence illuminera notre journée',
    'Invitation Nominative',
    'Je serai présent(e)',
    'Je ne pourrai pas venir',
    'Choix de boisson',
    'Code d’invitation',
    'Envoyer mon message',
    'Attention & Cadeaux',
    'Réalisé par Cayo Nexus',
  ]) {
    assert.ok(
      prestigeNormalized.includes(exactPhrase),
      `PrestigeWeddingRenderer doit contenir "${exactPhrase}"`,
    );
    const allPrestigeText = JSON.stringify(prestige);
    assert.ok(
      allPrestigeText.includes(exactPhrase),
      `Le schéma éditeur Prestige doit annoncer "${exactPhrase}"`,
    );
  }

  for (const exactClassicPhrase of [
    'Invitation',
    'Veuillez confirmer votre présence s’il vous plaît',
    'Cliquer et Valider*',
    'Boissons non alcoolisées',
    'Boissons alcoolisées',
    'Enter your message',
    'Merci',
  ]) {
    assert.ok(
      classicNormalized.includes(exactClassicPhrase),
      `InvitationCardRenderer doit contenir "${exactClassicPhrase}"`,
    );
    const allClassicText = JSON.stringify(classic);
    assert.ok(
      allClassicText.includes(exactClassicPhrase),
      `Le schéma éditeur Classique doit annoncer "${exactClassicPhrase}"`,
    );
  }

  // 4. Vérifier que InvitationsPage consomme bien le schéma dynamique et affiche les blocs de mots exacts
  assert.ok(studioSource.includes('getTemplateEditorSchema(templateKey)'));
  assert.ok(studioSource.includes('ModelExactCopyNotice'));
  assert.ok(studioSource.includes('editorSchema.features.showFixedBackground'));
  assert.ok(studioSource.includes('editorSchema.features.showStoryText'));
  assert.ok(studioSource.includes('editorSchema.features.showDressCodeInWelcome'));
  assert.ok(studioSource.includes('editorSchema.features.showProgramSteps'));
  assert.ok(studioSource.includes('editorSchema.features.showCustomStyleControls'));

  console.log('ALL_TEMPLATE_EDITOR_SCHEMA_TESTS_PASSED (4/4)');
}

runTests();
