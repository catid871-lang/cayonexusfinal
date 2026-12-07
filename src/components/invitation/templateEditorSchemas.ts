import type { InvitationTemplateKey } from '../../types/domain';

export type StudioEditorSectionKey =
  | 'all'
  | 'couverture'
  | 'accueil'
  | 'soiree'
  | 'rsvp_boissons'
  | 'livredor_merci'
  | 'style';

export interface TemplateEditorSchema {
  templateKey: InvitationTemplateKey;
  templateLabel: string;
  studioSubtitle: string;
  tabs: Array<{ id: StudioEditorSectionKey; label: string }>;
  features: {
    showFixedBackground: boolean;
    showStoryText: boolean;
    showDressCodeInCover: boolean;
    showDressCodeInWelcome: boolean;
    showProgramSteps: boolean;
    showCustomStyleControls: boolean;
  };
  sections: {
    couverture: {
      heading: string;
      description: string;
      exactCopyLabel: string;
      exactCopyLines: string[];
      coupleNamesLabel: string;
      coupleNamesHint: string;
      coupleNamesPlaceholder: string;
      dateLabel: string;
      datePlaceholder: string;
      whatsappLabel: string;
      whatsappHint: string;
      coverPhotoTitle: string;
      coverPhotoEmptyHint: string;
      storyPhotoTitle: string;
    };
    accueil: {
      heading: string;
      description: string;
      exactCopyLabel: string;
      exactCopyLines: string[];
      introLabel: string;
      introPlaceholder: string;
      introEmptyFallback: string;
      dressCodeSectionTitle: string;
      dressCodeEmptyFallback: string;
      storyPhotoTitle: string;
      storyPhotoHint: string;
      galleryTitle: string;
      galleryHint: string;
    };
    soiree: {
      heading: string;
      description: string;
      exactCopyLabel: string;
      exactCopyLines: string[];
      leftGroupTitle: string;
      rightGroupTitle: string;
      receptionTitleLabel: string;
      receptionTitlePlaceholder: string;
      receptionTitleFallback: string;
      ceremonyTitleLabel: string;
      ceremonyTitlePlaceholder: string;
      receptionTimeLabel: string;
      receptionTimePlaceholder: string;
      receptionVenueLabel: string;
      receptionVenuePlaceholder: string;
      receptionAddressLabel: string;
      receptionAddressPlaceholder: string;
      receptionMapsLabel: string;
      ceremonyVenueLabel: string;
      ceremonyVenuePlaceholder: string;
      ceremonyAddressLabel: string;
      ceremonyAddressPlaceholder: string;
      ceremonyTimeLabel: string;
      ceremonyTimePlaceholder: string;
      ceremonyMapsLabel: string;
    };
    rsvp_boissons: {
      heading: string;
      description: string;
      exactCopyLabel: string;
      exactCopyLines: string[];
      rsvpCardTitle: string;
      rsvpNoteLabel: string;
      rsvpNotePlaceholder: string;
      rsvpNoteFallback: string;
      drinksTitle: string;
    };
    livredor_merci: {
      heading: string;
      description: string;
      exactCopyLabel: string;
      exactCopyLines: string[];
      guestbookCardTitle: string;
      guestbookPromptLabel: string;
      guestbookPromptPlaceholder: string;
      guestbookPromptFallback: string;
      giftsCardTitle: string;
      giftTitleLabel: string;
      giftTitlePlaceholder: string;
      giftNoteLabel: string;
      giftNotePlaceholder: string;
      giftNoteFallback: string;
      closingCardLabel: string;
      closingPlaceholder: string;
      closingFallback: string;
      closingHintSuffix: string;
    };
    style: {
      heading: string;
      description: string;
      fixedStyleTitle?: string;
      fixedStyleSummary?: string;
      fixedPaletteSwatches?: Array<{ label: string; hex: string }>;
    };
  };
}

export const TEMPLATE_EDITOR_SCHEMAS: Record<InvitationTemplateKey, TemplateEditorSchema> = {
  classic_cayo: {
    templateKey: 'classic_cayo',
    templateLabel: 'Classique Cayo',
    studioSubtitle:
      'Chaque bloc ci-dessous affiche les titres, libellés et textes exacts rendus sur le carton « Classique Cayo ».',
    tabs: [
      { id: 'all', label: 'Tout' },
      { id: 'couverture', label: '1. Couverture & Médias' },
      { id: 'accueil', label: '2. Accueil & Carrousel' },
      { id: 'soiree', label: '3. Soirée & Lieux' },
      { id: 'rsvp_boissons', label: '4. Table, RSVP & Boissons' },
      { id: 'livredor_merci', label: '5. Livre d’or & Merci' },
      { id: 'style', label: '6. Style & Couleurs' },
    ],
    features: {
      showFixedBackground: true,
      showStoryText: true,
      showDressCodeInCover: false,
      showDressCodeInWelcome: false,
      showProgramSteps: true,
      showCustomStyleControls: true,
    },
    sections: {
      couverture: {
        heading: '1. Couverture, Fond fixe & Musique (Section 1)',
        description:
          'Écran d’ouverture avec arche asymétrique, fond immobile plein écran, date calligraphiée et bouton WhatsApp bas-droite.',
        exactCopyLabel: 'Mots exacts affichés sur Classique Cayo',
        exactCopyLines: [
          'Grand titre calligraphié : « Invitation »',
          'Noms en filigrane + nom de famille en majuscules + Date en bas de la photo',
          'Pied de page : « © [Année]. Cayo Nexus. All rights reserved. »',
        ],
        coupleNamesLabel: 'Noms affichés sur la couverture & carte « Merci »',
        coupleNamesHint: 'Prénom NOM & Prénom NOM (séparés en escalier sur l’arche et sur « Merci »).',
        coupleNamesPlaceholder: 'ex. Bénédicte MBUYI & Henock KALONJI',
        dateLabel: 'Date affichée (Couverture & carte « Merci »)',
        datePlaceholder: 'ex. Le 02 Août 2026',
        whatsappLabel: 'Numéro WhatsApp protocole (bouton vert flottant bas-droite)',
        whatsappHint: 'Ouvre WhatsApp depuis l’icône verte permanente.',
        coverPhotoTitle: 'Photo de couverture (arche & aperçu WhatsApp OG)',
        coverPhotoEmptyHint:
          'Apparaît dans l’arche asymétrique et sur l’aperçu WhatsApp (JPEG, PNG, WebP · max 10 Mo).',
        storyPhotoTitle: 'Photo souvenir secondaire (optionnel)',
      },
      accueil: {
        heading: '2. Mot d’accueil & Carrousel (Section 2)',
        description:
          'S’affiche sous le nom personnalisé de l’invité dans le premier panneau translucide.',
        exactCopyLabel: 'Mots exacts affichés sur Classique Cayo',
        exactCopyLines: [
          'En-tête invité : « [Nom complet de l’invité] » (et « Accompagné(e) de : ... » si applicable)',
          'Texte affiché si le champ intro reste vide : « Les familles ont l’immense joie de vous convier à partager ce moment unique et précieux à nos côtés. »',
        ],
        introLabel: 'Texte d’introduction familial *',
        introPlaceholder:
          'Les familles ont l’immense joie de vous convier à partager ce moment unique et précieux à nos côtés.',
        introEmptyFallback:
          'Les familles ont l’immense joie de vous convier à partager ce moment unique et précieux à nos côtés.',
        dressCodeSectionTitle: 'Dress Code',
        dressCodeEmptyFallback: '',
        storyPhotoTitle: 'Photo souvenir secondaire (optionnel)',
        storyPhotoHint: 'S’affiche centrée sous le texte d’accueil si ajoutée.',
        galleryTitle: 'Carrousel photos',
        galleryHint: 'S’affiche sur l’invitation dès 2 photos ajoutées.',
      },
      soiree: {
        heading: '3. Bloc « Soirée », Lieux & Programme (Section 3)',
        description:
          'Pilote exactement l’encadré bordé verticalement : titre script, sous-titre, « Heure · », « Adresse : » et « Référence : ».',
        exactCopyLabel: 'Mots exacts affichés sur Classique Cayo',
        exactCopyLines: [
          'Libellés fixes des lignes : « Heure · » · « Adresse : » · « Référence : »',
          'Liens Google Maps : « Itinéraire Maps » et « Itinéraire cérémonie »',
        ],
        leftGroupTitle: 'En-tête, « Heure · » & Ligne « Adresse : »',
        rightGroupTitle: 'Ligne « Référence : » & Cérémonie préalable',
        receptionTitleLabel: 'Grand titre script',
        receptionTitlePlaceholder: 'Soirée',
        receptionTitleFallback: 'Soirée',
        ceremonyTitleLabel: 'Sous-titre (sous le titre script)',
        ceremonyTitlePlaceholder: 'ex. Coutumière',
        receptionTimeLabel: 'Heure principale (« Heure · » et carte « Merci »)',
        receptionTimePlaceholder: '19H00',
        receptionVenueLabel: 'Nom de la salle / lieu (gras sous « Adresse : »)',
        receptionVenuePlaceholder: 'ex. Chapiteau de rêve Aqua Splash',
        receptionAddressLabel: 'Adresse détaillée (sous « Adresse : »)',
        receptionAddressPlaceholder: 'ex. 14e rue Limete poids lourd',
        receptionMapsLabel: 'Lien Google Maps (« Itinéraire Maps »)',
        ceremonyVenueLabel: 'Repère d’accès (affiché sous « Référence : »)',
        ceremonyVenuePlaceholder: 'ex. Dans l’enceinte de Aqua Splash',
        ceremonyAddressLabel: 'Précision de repère secondaire (optionnel)',
        ceremonyAddressPlaceholder: 'ex. Entrée VIP / Paroisse',
        ceremonyTimeLabel: 'Heure cérémonie préalable (masqué si vide)',
        ceremonyTimePlaceholder: 'ex. 10h00 (laisser vide si non applicable)',
        ceremonyMapsLabel: 'Lien Google Maps secondaire (« Itinéraire cérémonie »)',
      },
      rsvp_boissons: {
        heading: '4. Table, Confirmation RSVP & Boissons (Sections 4 & 5)',
        description:
          'Pilote la section double colonne « TABLE + QR code » et le choix des boissons.',
        exactCopyLabel: 'Mots exacts affichés sur Classique Cayo',
        exactCopyLines: [
          'Titre : « TABLE [Nom de table] » (ou « TABLE À attribuer »)',
          'Colonne RSVP : « Veuillez confirmer votre présence s’il vous plaît » · « Cliquer et Valider* » · « Je confirme » · « Valider ici » · « Je ne pourrai pas venir »',
          'Colonne QR : « Veuillez télécharger votre qrcode et présenter à l’entrée » · bouton « Télécharger »',
          'Section Boissons : « Boissons non alcoolisées » / « Boissons alcoolisées » · « veuillez cochez la boisson de votre choix* » · bouton « Envoyer »',
        ],
        rsvpCardTitle: 'Bloc « TABLE » & Confirmation RSVP',
        rsvpNoteLabel: 'Note complémentaire RSVP (affichée sous les boutons de confirmation)',
        rsvpNotePlaceholder:
          'ex. Veuillez confirmer avant le 25 juillet et présenter votre QR code à l’entrée.',
        rsvpNoteFallback: 'Masquée si laissée vide.',
        drinksTitle: 'Carte des boissons',
      },
      livredor_merci: {
        heading: '5. Livre d’or, Cadeaux & Mot de fin (Sections 6, 7 & 8)',
        description:
          'Textes des trois cartes finales : Livre d’or, Remerciements/Cadeaux et Cœur floral « Merci ».',
        exactCopyLabel: 'Mots exacts affichés sur Classique Cayo',
        exactCopyLines: [
          'Livre d’or : « Signé : » · champ « Enter your message » · bouton « Envoyer »',
          'Carte finale : cœur floral « Merci » + pétale blanc avec heure, prénoms et date',
        ],
        guestbookCardTitle: 'Section 6 · Livre d’or (carte intégrée)',
        guestbookPromptLabel: 'Texte d’invitation du Livre d’or',
        guestbookPromptPlaceholder:
          'Laissez-nous un petit mot... Un message, un souvenir, un conseil ou un mot doux...',
        guestbookPromptFallback:
          'Laissez-nous un petit mot... Un message, un souvenir, un conseil ou un mot doux... Chaque mot que vous laisserez dans ce livre aura une place dans notre cœur.',
        giftsCardTitle: 'Section 7 · Remerciements & Cadeaux',
        giftTitleLabel: 'Sous-titre majuscule au-dessus du texte (optionnel)',
        giftTitlePlaceholder: 'ex. Contributions & Enveloppes (laisser vide si inutile)',
        giftNoteLabel: 'Texte de remerciement / consignes cadeaux',
        giftNotePlaceholder:
          'Les mariés vous remercient sincèrement pour votre présence et votre soutien en ce jour si spécial...',
        giftNoteFallback:
          'Les mariés vous remercient sincèrement pour votre présence et votre soutien en ce jour si spécial. Ils privilégieront les contributions sous forme d’enveloppes.',
        closingCardLabel: 'Section 8 · Phrase sous la carte florale « Merci » (optionnel)',
        closingPlaceholder: 'ex. Merci de faire partie de notre histoire',
        closingFallback: 'Masquée si laissée vide.',
        closingHintSuffix: 'les prénoms et la date.',
      },
      style: {
        heading: '6. Thème, Couleurs, Opacité & Ornements',
        description:
          'Harmonisez la teinte translucide des panneaux et les ornements sur toute l’invitation Classique Cayo.',
      },
    },
  },
  prestige_wedding: {
    templateKey: 'prestige_wedding',
    templateLabel: 'Prestige Wedding',
    studioSubtitle:
      'Formulaire adapté au modèle « Prestige Wedding » : chaque champ correspond exactement aux blocs et textes affichés sur ce carton.',
    tabs: [
      { id: 'all', label: 'Tout' },
      { id: 'couverture', label: '1. Hero « Save the Date » & Médias' },
      { id: 'accueil', label: '2. Arche Ivoire & Dress Code' },
      { id: 'soiree', label: '3. Compte à rebours & Lieux' },
      { id: 'rsvp_boissons', label: '4. RSVP, Boissons & Pass QR' },
      { id: 'livredor_merci', label: '5. Livre d’or, Cadeaux & Merci' },
      { id: 'style', label: '6. Direction Artistique Prestige' },
    ],
    features: {
      showFixedBackground: false,
      showStoryText: false,
      showDressCodeInCover: false,
      showDressCodeInWelcome: true,
      showProgramSteps: false,
      showCustomStyleControls: false,
    },
    sections: {
      couverture: {
        heading: '1. Hero « Save the Date », Monogramme & Musique (Section 1)',
        description:
          'Ouverture cinématique brun espresso avec monogramme haut-droite, photo plein écran et lecteur audio/WhatsApp bas-gauche.',
        exactCopyLabel: 'Mots exacts affichés sur Prestige Wedding (Hero)',
        exactCopyLines: [
          'En-tête script : « Save the Date » · Prénoms : « PRÉNOM & PRÉNOM » · Date : « DD · Mois · YYYY »',
          'Signature script cuivrée : « Nous nous marions » · Monogramme : initiales haut-droite (ex. M&F)',
        ],
        coupleNamesLabel: 'Noms des mariés (Hero, Monogramme, Arche & « Merci »)',
        coupleNamesHint:
          'Extrait automatiquement « PRÉNOM & PRÉNOM » sur le Hero et le monogramme haut-droite (ex. M&F).',
        coupleNamesPlaceholder: 'ex. Moïse Tshisekedi & Florence Nzinga',
        dateLabel: 'Date du mariage (Hero « DD · Mois · YYYY », Compte à rebours & Triptyque)',
        datePlaceholder: 'ex. 16 · Décembre · 2026 ou Le 16 Décembre 2026',
        whatsappLabel: 'Numéro WhatsApp protocole (dock bas-gauche & pied de page « Contactez-nous sur WhatsApp »)',
        whatsappHint: 'Affiche le bouton WhatsApp dans le dock bas-gauche et le lien en bas du carton.',
        coverPhotoTitle: 'Photo principale Hero (plein écran & aperçu WhatsApp OG)',
        coverPhotoEmptyHint:
          'Sert d’image principale du Hero « Save the Date » et d’aperçu WhatsApp (JPEG, PNG, WebP · max 10 Mo).',
        storyPhotoTitle: 'Portrait circulaire au sommet de l’arche',
      },
      accueil: {
        heading: '2. Capsule Invité, Grande Arche Ivoire & « DRESS CODE » (Section 2)',
        description:
          'Capsule sombre nominative de l’invité suivie de la grande arche papeterie ivoire lignée.',
        exactCopyLabel: 'Mots exacts affichés sur Prestige Wedding (Capsule & Arche)',
        exactCopyLines: [
          'Capsule : « [Nom invité] » · « TABLE : [Nom / À attribuer à l’accueil] » · « X PLACES (Y ACCOMPAGNANTS) »',
          'Arche : « PRÉNOM NOM & PRÉNOM NOM » · votre texte d’accueil + phrase fixe « Votre présence illuminera notre journée »',
          'Encart pointillé : « DRESS CODE » (ou « Invitation Nominative » si les champs Dress Code sont vides)',
        ],
        introLabel: 'Texte d’accueil dans la grande arche ivoire *',
        introPlaceholder:
          'Entourés de leurs familles, ils ont l’immense joie de vous convier à leur mariage.',
        introEmptyFallback:
          'Entourés de leurs familles, ils ont l’immense joie de vous convier à leur mariage.',
        dressCodeSectionTitle: 'Encart pointillé cuivré « DRESS CODE »',
        dressCodeEmptyFallback:
          'Si ces 2 champs restent vides, l’encart affiche automatiquement : « Invitation Nominative » avec la date, l’heure et le lieu.',
        storyPhotoTitle: 'Portrait circulaire au sommet de l’arche ivoire (optionnel)',
        storyPhotoHint: 'Reprend automatiquement la photo Hero si laissé vide.',
        galleryTitle: 'Galerie « GALLERY · Nos Moments Précieux » & Triptyque daté',
        galleryHint: 'Alimente la section « Nos Moments Précieux » (carrousel SWIPE) et les 3 vignettes datées du compte à rebours.',
      },
      soiree: {
        heading: '3. Compte à rebours, Triptyque daté & Cartes Lieux (Section 3)',
        description:
          'Bloc sombre avec compte à rebours temps réel, triptyque photo JJ/MM/AA, bouton radar Google Maps et cartes lieux séparées.',
        exactCopyLabel: 'Mots exacts affichés sur Prestige Wedding (Célébration & Lieux)',
        exactCopyLines: [
          'Compteurs : « Jours » · « Heures » · « Minutes » · « Secondes » (ou « Le grand jour est arrivé »)',
          'Cartes lieux : « Lieu de la cérémonie » (si renseigné) et « Lieu de réception » · bouton « Itinéraire Google Maps »',
        ],
        leftGroupTitle: 'En-tête du bloc & Carte « Lieu de réception »',
        rightGroupTitle: 'Carte « Lieu de la cérémonie » (optionnelle — masquée si vide)',
        receptionTitleLabel: 'Titre au-dessus du compte à rebours',
        receptionTitlePlaceholder: 'Réception',
        receptionTitleFallback: 'Réception',
        ceremonyTitleLabel: 'Titre de la carte cérémonie',
        ceremonyTitlePlaceholder: 'Lieu de la cérémonie',
        receptionTimeLabel: 'Heure de la réception (carte « Lieu de réception » & compte à rebours)',
        receptionTimePlaceholder: '19h00',
        receptionVenueLabel: 'Nom de la salle (gras dans « Lieu de réception »)',
        receptionVenuePlaceholder: 'ex. Chapiteau de rêve Aqua Splash',
        receptionAddressLabel: 'Adresse de la réception',
        receptionAddressPlaceholder: 'ex. 14e rue Limete poids lourd',
        receptionMapsLabel: 'Lien Google Maps — Réception (« Itinéraire Google Maps »)',
        ceremonyVenueLabel: 'Nom du lieu de cérémonie (masque la carte si vide)',
        ceremonyVenuePlaceholder: 'ex. Paroisse Saint-Luc (laisser vide si réception seule)',
        ceremonyAddressLabel: 'Adresse de la cérémonie',
        ceremonyAddressPlaceholder: 'ex. Avenue de la Justice, Gombe',
        ceremonyTimeLabel: 'Heure de la cérémonie',
        ceremonyTimePlaceholder: 'ex. 11h00',
        ceremonyMapsLabel: 'Lien Google Maps — Cérémonie (« Itinéraire Google Maps »)',
      },
      rsvp_boissons: {
        heading: '4. Confirmation RSVP, « Choix de boisson » & « Code d’invitation » (Sections 5 & 6)',
        description:
          'Pilote la section RSVP avec confettis, la carte dégradée cuivrée des boissons et la carte sombre du QR pass.',
        exactCopyLabel: 'Mots exacts affichés sur Prestige Wedding (RSVP, Boissons & Pass QR)',
        exactCopyLines: [
          'Pastille RSVP : « En attente de confirmation » / « Présence confirmée » / « Absence enregistrée »',
          'Boutons RSVP : « Je serai présent(e) » · « Je ne pourrai pas venir »',
          'Carte Boissons : « Choix de boisson » · « Sélectionnez jusqu’à X boissons » · « Enregistrer mes boissons »',
          'Carte QR : « Code d’invitation » · « Table : ... » · « Télécharger le pass » · « Présentez ce code QR à l’accueil lors de votre arrivée. »',
        ],
        rsvpCardTitle: 'Section RSVP · Confirmation de présence',
        rsvpNoteLabel: 'Texte au-dessus des boutons RSVP',
        rsvpNotePlaceholder: 'Merci de confirmer votre présence.',
        rsvpNoteFallback: 'Merci de confirmer votre présence.',
        drinksTitle: 'Carte cuivrée « Choix de boisson »',
      },
      livredor_merci: {
        heading: '5. Livre d’or (fenêtre flottante), Cadeaux & Carte « Merci » (Section 7)',
        description:
          'Pilote la fenêtre Livre d’or ouverte depuis le bouton flottant bas-droite, la carte « Attention & Cadeaux » et la carte finale ivoire.',
        exactCopyLabel: 'Mots exacts affichés sur Prestige Wedding (Livre d’or, Cadeaux & Fin)',
        exactCopyLines: [
          'Livre d’or : titre « Livre d’or » · champ « Écrivez vos vœux aux mariés... » · bouton « Envoyer mon message »',
          'Carte Cadeaux : « Attention & Cadeaux » (masquée si titre et texte sont tous deux vides)',
          'Carte finale ivoire : « Merci » · noms · date · barre « Réalisé par Cayo Nexus » · « Contactez-nous sur WhatsApp »',
        ],
        guestbookCardTitle: 'Fenêtre Livre d’or (bouton flottant bas-droite)',
        guestbookPromptLabel: 'Texte d’introduction dans la fenêtre Livre d’or (optionnel)',
        guestbookPromptPlaceholder: 'Un vœu, un souvenir ou une bénédiction pour les mariés.',
        guestbookPromptFallback: 'Aucun sous-titre supplémentaire si laissé vide.',
        giftsCardTitle: 'Carte sombre « Attention & Cadeaux »',
        giftTitleLabel: 'Titre de la carte Cadeaux',
        giftTitlePlaceholder: 'Attention & Cadeaux',
        giftNoteLabel: 'Message Cadeaux & Enveloppes (carte masquée si titre et message vides)',
        giftNotePlaceholder:
          'Merci pour votre présence, votre soutien et votre générosité...',
        giftNoteFallback: 'Masqué si laissé vide.',
        closingCardLabel: 'Carte finale ivoire « Merci » — Phrase sous « Merci »',
        closingPlaceholder: 'Merci de faire partie de notre histoire',
        closingFallback: 'Merci de faire partie de notre histoire',
        closingHintSuffix: 'les prénoms des mariés et la date formatée « DD · Mois · YYYY ».',
      },
      style: {
        heading: '6. Direction Artistique « Prestige Wedding »',
        description:
          'Ce modèle applique une palette éditoriale haute couture fixe afin de préserver son rendu cinématique et ses contrastes.',
        fixedStyleTitle: 'Palette & Ornaments fixes du modèle Prestige Wedding',
        fixedStyleSummary:
          'Prestige Wedding utilise ses propres teintes (Brun Espresso, Cuivre brûlé, Papeterie Ivoire lignée) et des animations dédiées. Les réglages de thème libre sont réservés au modèle Classique Cayo.',
        fixedPaletteSwatches: [
          { label: 'Fond Espresso', hex: '#1E130D' },
          { label: 'Cuivre Signature', hex: '#DF5F23' },
          { label: 'Papeterie Ivoire', hex: '#FCF4EA' },
          { label: 'Encre Espresso', hex: '#2A170F' },
        ],
      },
    },
  },
};

export function getTemplateEditorSchema(
  templateKey?: InvitationTemplateKey | null,
): TemplateEditorSchema {
  return templateKey === 'prestige_wedding'
    ? TEMPLATE_EDITOR_SCHEMAS.prestige_wedding
    : TEMPLATE_EDITOR_SCHEMAS.classic_cayo;
}
