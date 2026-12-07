import React from 'react';
import { InvitationCardRenderer } from './InvitationCardRenderer';
import {
  type InvitationRendererProps,
  sanitizeInvitationTemplateKey,
} from './invitationTemplates';
import { PrestigeWeddingRenderer } from './prestige-wedding/PrestigeWeddingRenderer';

/**
 * Aiguilleur de modèle d'invitation numérique.
 * Délègue vers le moteur isolé correspondant à `eventSnapshot.templateKey`,
 * avec repli strict vers Classique Cayo (`InvitationCardRenderer`) pour tous les événements historiques.
 */
export const InvitationTemplateDispatcher: React.FC<InvitationRendererProps> = (props) => {
  const templateKey = sanitizeInvitationTemplateKey(props.invitation.eventSnapshot?.templateKey);

  if (templateKey === 'prestige_wedding') {
    return <PrestigeWeddingRenderer {...props} />;
  }

  return <InvitationCardRenderer {...props} />;
};
