import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeAsymmetricArchPath } from '../src/lib/classicCayoAnimations.ts';

function runTests() {
  // 1. Vérifier que computeAsymmetricArchPath génère un tracé SVG exact 6px hors de l'arche
  const archMobile = computeAsymmetricArchPath(375, 550);
  assert.equal(archMobile.viewBox, '0 0 387 562');
  assert.ok(archMobile.path.startsWith('M 0 311'), 'Tracé SVG doit démarrer en bas-gauche');
  assert.ok(archMobile.path.includes('L 0 0'), 'Tracé SVG doit monter vers le coin haut-gauche');
  assert.ok(archMobile.path.includes('A 201.0 251.0 0 0 1 387 251.0'), 'Arc haut-droite (+6px)');
  assert.ok(archMobile.path.includes('A 176.0 251.0 0 0 1 0 311'), 'Arc bas-gauche (+6px)');

  // Cas de redimensionnement serré : les rayons doivent rester bornés sans déborder
  const archCompact = computeAsymmetricArchPath(180, 400);
  assert.equal(archCompact.viewBox, '0 0 192 412');
  assert.ok(archCompact.path.startsWith('M 0 '));

  // 2. Vérifier la portée stricte du CSS et l'absence de propriétés interdites
  const cssSource = fs.readFileSync(
    path.resolve('src/components/invitation/classicCayoAnimations.css'),
    'utf8',
  );
  assert.ok(cssSource.includes('html.js .cayo-invitation-scope.cayo-motion-enabled [data-reveal]'));
  assert.ok(cssSource.includes('@media (prefers-reduced-motion: reduce)'));
  assert.ok(cssSource.includes('stroke-dasharray: 0.12 0.88'));
  assert.ok(cssSource.includes('cayoCoverPhotoSlowZoom'));
  assert.ok(!cssSource.includes('prestige-wedding-root'), 'Ne doit jamais toucher Prestige');
  assert.ok(!cssSource.includes('backdrop-filter'), 'Pas de backdrop-filter animé');

  // 3. Vérifier InvitationCardRenderer : aucune ancienne logique React d'intro/scroll + hooks présents
  const classicSource = fs.readFileSync(
    path.resolve('src/components/invitation/InvitationCardRenderer.tsx'),
    'utf8',
  );
  assert.ok(!classicSource.includes('RevealSection'), 'Ancien RevealSection neutralisé');
  assert.ok(!classicSource.includes('heroRevealed'), 'Ancien heroRevealed neutralisé');
  assert.ok(!classicSource.includes('makeHeroRevealStyle'), 'Ancien makeHeroRevealStyle neutralisé');
  assert.ok(classicSource.includes("data-cayo-cover=\"true\""));
  assert.ok(classicSource.includes("data-cayo-arch-svg=\"true\""));
  assert.ok(classicSource.includes('cayo-carousel-slide'));
  assert.ok(classicSource.includes('Validé ✓'));
  assert.ok(classicSource.includes('Envoyé ✓'));
  assert.ok(classicSource.includes('cayo-check-icon'));

  // 4. Vérifier que PrestigeWeddingRenderer reste 100% intact et isolé
  const prestigeSource = fs.readFileSync(
    path.resolve('src/components/invitation/prestige-wedding/PrestigeWeddingRenderer.tsx'),
    'utf8',
  );
  assert.ok(!prestigeSource.includes('classicCayoAnimations'));
  assert.ok(!prestigeSource.includes('cayo-invitation-scope'));

  // 5. Vérifier index.html contient html.js
  const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf8');
  assert.ok(indexHtml.includes("document.documentElement.classList.add('js')"));

  // 6. Vérifier le verrou anti-flash de la photo de couverture en arrière-plan pendant le chargement
  assert.ok(cssSource.includes('.cayo-backdrop-photo-wrap'));
  assert.ok(cssSource.includes('.is-cayo-intro-started .cayo-backdrop-photo-wrap.is-backdrop-loaded'));
  assert.ok(cssSource.includes('.cayo-sections-stack'));
  assert.ok(classicSource.includes('pendingBackgroundSigning'));
  assert.ok(classicSource.includes('settledMediaBatchKey'));
  assert.ok(classicSource.includes('cayo-backdrop-photo-wrap'));
  assert.ok(classicSource.includes('data-cayo-backdrop-img="true"'));
  assert.ok(classicSource.includes('data-cayo-backdrop-expected'));

  const controllerSource = fs.readFileSync(
    path.resolve('src/lib/classicCayoAnimations.ts'),
    'utf8',
  );
  assert.ok(controllerSource.includes('is-cayo-intro-started'));
  assert.ok(controllerSource.includes('[data-cayo-backdrop-img="true"]'));
  assert.ok(controllerSource.includes('[data-cayo-arch-img="true"]'));

  console.log('ALL_CLASSIC_CAYO_ANIMATION_TESTS_PASSED (6/6)');
}

runTests();
