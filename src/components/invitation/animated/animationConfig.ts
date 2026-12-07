/**
 * Configuration centralisée de l'animation et des placeholders
 * pour l'invitation de mariage animée (Cayo Nexus).
 * Modifiez uniquement ces constantes pour ajuster les durées, distances,
 * opacités, photos et textes sans toucher à la logique des composants.
 */

export const ANIMATION_TIMINGS = {
  /** Délai initial montrant uniquement la photo de fond avant l'entrée douce de la couverture (ms) */
  heroBackdropInitialDelayMs: 450,
  /** Durée douce d'apparition de la couverture (ms) */
  heroEntranceDurationMs: 900,
  /** Décalage progressif entre les éléments de la couverture (ms) */
  heroElementStaggerMs: 110,
  /** Durée de révélation douce au scroll de chaque carte et de ses éléments (ms) */
  scrollRevealDurationMs: 750,
  /** Décalage progressif (stagger) entre chaque élément interne d'une carte (ms) */
  scrollItemStaggerMs: 85,
  /** Fondu très court utilisé lorsque prefers-reduced-motion est activé (ms) */
  reducedMotionFadeMs: 180,
  /** Constantes conservées pour la démo standalone */
  heroVisibleInitialMs: 3400,
  heroCutDurationMs: 50,
  backdropSoloHoldMs: 1800,
  heroStableHoldMs: 2900,
} as const;

export const ANIMATION_DISTANCES = {
  /** Translation verticale douce du titre "Invitation" à l'entrée (px) */
  heroTitleTranslateY: 10,
  /** Translation verticale douce de la carte arche à l'entrée (px) */
  heroArchCardTranslateY: 22,
  /** Translation verticale douce de la bande basse / haut de carte à l'entrée (px) */
  heroBottomStripTranslateY: 20,
  /** Décalage vertical doux des textes internes de la couverture (px) */
  heroInnerTextTranslateY: 10,
  /** Décalage vertical doux de chaque carte avant révélation au scroll (px) */
  scrollCardTranslateY: 20,
  /** Décalage vertical doux de chaque élément interne avant révélation (px) */
  scrollItemTranslateY: 12,
} as const;

export const ANIMATION_OPACITIES = {
  /** Opacité de départ douce des cartes avant leur entrée dans l'écran */
  scrollCardInitial: 0.45,
  /** Opacité finale des cartes après révélation */
  scrollCardFinal: 1,
  /** Opacité du fond blanc translucide des cartes de contenu (65-70 %, sans flou) */
  contentCardBackgroundAlpha: 0.68,
  /** Opacité du fond blanc/beige de la bande basse du Hero (~80 %) */
  heroBottomStripAlpha: 0.8,
  /** Assombrissement léger appliqué par-dessus la Photo A du Hero */
  heroPhotoADarkenAlpha: 0.24,
} as const;

export const ANIMATION_EASINGS = {
  /** Courbe très douce et progressive (aucun à-coup) pour couverture, cartes et éléments */
  easeOut: 'cubic-bezier(0.16, 1, 0.3, 1)',
  /** Transition linéaire conservée pour compatibilité */
  cut: 'linear',
} as const;

export const SCROLL_OBSERVER_CONFIG = {
  /** Déclenchement doux dès que ~16 % de la carte ou du groupe est visible */
  cardTriggerThreshold: 0.16,
  /** Seuil de visibilité du Hero */
  heroVisibilityThreshold: 0.05,
} as const;

/**
 * Placeholders SVG intégrés (instantanés, 0 latence réseau).
 * Remplacez simplement `photoAUrl` et `photoBUrl` par vos propres URLs d'images.
 */
const PLACEHOLDER_PHOTO_A_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1280">
  <defs>
    <linearGradient id="bgA" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#3F2D20"/>
      <stop offset="55%" stop-color="#281C14"/>
      <stop offset="100%" stop-color="#17100B"/>
    </linearGradient>
    <radialGradient id="haloA" cx="50%" cy="38%" r="52%">
      <stop offset="0%" stop-color="#70513B" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="#1A120D" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="720" height="1280" fill="url(#bgA)"/>
  <rect width="720" height="1280" fill="url(#haloA)"/>
  <!-- Silhouettes placeholder du couple en tenue sombre -->
  <g fill="#0E0B09" opacity="0.88">
    <circle cx="295" cy="445" r="76"/>
    <path d="M180 1120 C185 730 225 565 295 565 C365 565 398 730 405 1120 Z"/>
    <circle cx="435" cy="395" r="82"/>
    <path d="M325 1120 C330 680 370 520 440 520 C520 520 560 690 568 1120 Z"/>
  </g>
</svg>
`);

const PLACEHOLDER_PHOTO_B_SVG = encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 1600">
  <defs>
    <linearGradient id="bgB" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#8C6E54"/>
      <stop offset="45%" stop-color="#73563F"/>
      <stop offset="100%" stop-color="#533B2A"/>
    </linearGradient>
    <radialGradient id="haloB" cx="52%" cy="35%" r="58%">
      <stop offset="0%" stop-color="#CBB094" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#4A3525" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="720" height="1600" fill="url(#bgB)"/>
  <rect width="720" height="1600" fill="url(#haloB)"/>
  <!-- Silhouettes placeholder du couple assis en tons beige/brun chaud -->
  <g fill="#D8C4AF" opacity="0.55">
    <circle cx="275" cy="430" r="72"/>
    <path d="M170 1180 C175 720 215 540 285 540 C355 540 390 720 395 1180 Z"/>
    <circle cx="445" cy="390" r="76"/>
    <path d="M335 1240 C340 690 385 510 450 510 C525 510 560 700 565 1240 Z"/>
  </g>
</svg>
`);

export interface WeddingAnimationContent {
  photoAUrl: string;
  photoBUrl: string;
  heroTitle: string;
  firstPartnerFirstName: string;
  firstPartnerLastName: string;
  secondPartnerFirstName: string;
  secondPartnerLastName: string;
  eventDateLabel: string;
  guestNamePlaceholder: string;
  messageBody: string;
  soireeTitle: string;
  soireeSubtitle: string;
  soireeTime: string;
  soireeAddressTitle: string;
  soireeAddressLines: string;
  soireeReference: string;
  tableTitle: string;
  drinksNonAlcoholic: string[];
  drinksAlcoholic: string[];
  whatsappUrl: string;
}

export const PLACEHOLDER_CONTENT: WeddingAnimationContent = {
  photoAUrl: `data:image/svg+xml;charset=utf-8,${PLACEHOLDER_PHOTO_A_SVG}`,
  photoBUrl: `data:image/svg+xml;charset=utf-8,${PLACEHOLDER_PHOTO_B_SVG}`,
  heroTitle: 'Invitation',
  firstPartnerFirstName: 'Prénom A',
  firstPartnerLastName: 'NOM A',
  secondPartnerFirstName: 'Prénom B',
  secondPartnerLastName: 'NOM B',
  eventDateLabel: 'le 00 mois 2026',
  guestNamePlaceholder: 'Mr / Mme Invité(e)',
  messageBody:
    'Texte de bienvenue en placeholder : remplacez ce paragraphe par votre message personnalisé destiné à vos proches.',
  soireeTitle: 'Soirée',
  soireeSubtitle: 'Réception',
  soireeTime: '19H00',
  soireeAddressTitle: 'Lieu de réception placeholder',
  soireeAddressLines: 'Adresse complète ligne 1\nIndication complémentaire ligne 2',
  soireeReference: 'Point de repère à remplacer',
  tableTitle: 'TABLE PLACEHOLDER',
  drinksNonAlcoholic: ['Boisson sans alcool 1', 'Boisson sans alcool 2', 'Boisson sans alcool 3'],
  drinksAlcoholic: ['Boisson alcoolisée 1', 'Boisson alcoolisée 2', 'Boisson alcoolisée 3'],
  whatsappUrl: 'https://wa.me/243000000000',
};
