import type { InvitationTemplateKey, PublicInvitationRecord } from '../../types/domain';

export const DEFAULT_INVITATION_TEMPLATE_KEY: InvitationTemplateKey = 'classic_cayo';

export interface InvitationRendererProps {
  invitation: PublicInvitationRecord;
  previewMode?: boolean;
  previewVariant?: 'mobile' | 'desktop';
  heroLoop?: boolean;
  resolvedMediaUrls?: Record<string, string>;
  onSubmitRsvpAndDrinks?: (
    rsvpStatus: 'confirmed' | 'declined',
    selectedDrinks: string[],
    attendingCount: number,
    companionNames: string[],
  ) => Promise<void>;
  onSubmitGuestbook?: (authorName: string, message: string) => Promise<void>;
}

export interface InvitationTemplateDefinition {
  key: InvitationTemplateKey;
  label: string;
  badge: string;
  tagline: string;
  description: string;
  previewPalette: {
    backdrop: string;
    surface: string;
    accent: string;
    ink: string;
  };
}

export const INVITATION_TEMPLATES: readonly InvitationTemplateDefinition[] = [
  {
    key: 'classic_cayo',
    label: 'Classique Cayo',
    badge: 'Modèle historique',
    tagline: 'Arche romantique & 8 sections translucides',
    description:
      'Carton signature Cayo Nexus avec arche asymétrique, carrousel photo, bloc Soirée encadré et carte finale florale.',
    previewPalette: {
      backdrop: '#5B4333',
      surface: '#EAE1D6',
      accent: '#D6A954',
      ink: '#111111',
    },
  },
  {
    key: 'prestige_wedding',
    label: 'Prestige Wedding',
    badge: 'Nouveau modèle',
    tagline: 'Architecture éditoriale dédiée mariage',
    description:
      'Nouveau moteur isolé Prestige Wedding, prêt pour la direction artistique mariage haute couture sans impacter les anciens événements.',
    previewPalette: {
      backdrop: '#1C1815',
      surface: '#FBF8F3',
      accent: '#C9A25B',
      ink: '#1E1915',
    },
  },
] as const;

export function sanitizeInvitationTemplateKey(raw?: unknown): InvitationTemplateKey {
  if (raw === 'prestige_wedding') {
    return 'prestige_wedding';
  }
  return DEFAULT_INVITATION_TEMPLATE_KEY;
}
