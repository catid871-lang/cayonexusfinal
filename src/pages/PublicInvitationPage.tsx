import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { InvitationTemplateDispatcher } from '../components/invitation/InvitationTemplateDispatcher';
import {
  fetchPublicInvitation,
  submitPublicGuestbookMessage,
  submitPublicRsvpAndDrinks,
} from '../services/publicInvitationService';
import type { PublicInvitationRecord } from '../types/domain';

function normalizePublicIdentifier(raw?: string | null): string {
  if (!raw) return '';
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    decoded = raw;
  }
  return decoded
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[.,;:!?)\]]+$/, '')
    .trim()
    .toLowerCase();
}

function extractCodeFromBrowserPathname(): string {
  if (typeof window === 'undefined' || !window.location?.pathname) return '';
  const path = window.location.pathname;
  const match = path.match(/^\/(?:i|invite|invitation)\/([^/?#]+)/i);
  if (match?.[1]) {
    return normalizePublicIdentifier(match[1]);
  }
  const cleanSegments = path.split('/').filter(Boolean);
  if (cleanSegments.length >= 2) {
    return normalizePublicIdentifier(cleanSegments[1]);
  }
  return '';
}

export const PublicInvitationPage: React.FC = () => {
  const { token, slug } = useParams<{ token?: string; slug?: string }>();
  const [searchParams] = useSearchParams();
  const [invitation, setInvitation] = useState<PublicInvitationRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const queryInviteToken =
    searchParams.get('invite') || searchParams.get('token') || searchParams.get('code');

  const normalizedIdentifier = React.useMemo(() => {
    const pathnameCode = extractCodeFromBrowserPathname();
    const primary = token || pathnameCode || queryInviteToken || slug || '';
    return normalizePublicIdentifier(primary);
  }, [token, queryInviteToken, slug]);

  const fallbackSlugIdentifier = React.useMemo(() => {
    if (!slug || !queryInviteToken) return '';
    return normalizePublicIdentifier(slug);
  }, [slug, queryInviteToken]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!normalizedIdentifier) {
        setError('Lien d’invitation manquant.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        let data = await fetchPublicInvitation(normalizedIdentifier);
        if (!data && fallbackSlugIdentifier && fallbackSlugIdentifier !== normalizedIdentifier) {
          data = await fetchPublicInvitation(fallbackSlugIdentifier);
        }
        if (!active) return;
        if (!data) {
          setError('Aucune invitation ne correspond à ce code ou ce lien n’est plus valide.');
        } else {
          setInvitation(data);
        }
      } catch {
        if (!active) return;
        setError('Impossible de charger l’invitation pour le moment. Vérifiez votre connexion.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [normalizedIdentifier, fallbackSlugIdentifier, retryTick]);

  useEffect(() => {
    if (!invitation) return;
    const ev = invitation.eventSnapshot;
    const couple = (ev.coupleNames || ev.title || 'Invitation Personnelle').trim();
    const ogTitle =
      ev.eventType === 'WEDDING'
        ? couple.toLowerCase().startsWith('invitation de mariage')
          ? couple
          : `Invitation de mariage – ${couple}`
        : `Invitation – ${ev.title || couple}`;
    const dateClean = (ev.eventDateLabel || '').replace(/^le\s+/i, '').trim();
    const placeClean = (ev.venueCity || ev.venueName || '').trim();
    const baseDesc =
      ev.eventType === 'WEDDING'
        ? `${couple} vous invitent à célébrer leur union`
        : `${couple} vous invitent à partager cet événement`;
    const ogDescription = [baseDesc, [dateClean, placeClean].filter(Boolean).join(' - ')]
      .filter(Boolean)
      .join(' · ');
    const rawCover = (ev.coverImageUrl || ev.coverOgSignedUrl || '').trim();
    const ogImage = rawCover.startsWith('https://')
      ? rawCover
      : `${window.location.origin}/default-event-cover.jpg`;

    document.title = ogTitle;

    const upsertMeta = (attr: 'property' | 'name', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    upsertMeta('name', 'description', ogDescription);
    upsertMeta('property', 'og:title', ogTitle);
    upsertMeta('property', 'og:description', ogDescription);
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('property', 'og:image:secure_url', ogImage);
    upsertMeta('name', 'twitter:title', ogTitle);
    upsertMeta('name', 'twitter:description', ogDescription);
    upsertMeta('name', 'twitter:image', ogImage);
  }, [invitation]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#5B4333] flex items-center justify-center p-6">
        <div className="bg-[#EAE1D6] px-7 py-6 text-center text-[#111111] max-w-xs w-full shadow-2xl">
          <p className="text-xl font-semibold" style={{ fontFamily: 'var(--font-invitation-serif)' }}>
            Ouverture de votre invitation...
          </p>
          <p className="mt-1.5 text-xs text-[#4A382B]">Maison des Invitations · Cayo Nexus</p>
        </div>
      </div>
    );
  }

  if (error || !invitation) {
    return (
      <div className="min-h-screen bg-[#5B4333] flex items-center justify-center p-6">
        <div className="bg-[#EAE1D6] px-7 py-8 text-center text-[#111111] max-w-sm w-full shadow-2xl space-y-4">
          <AlertCircle className="h-8 w-8 mx-auto text-[#5B4333]" />
          <div>
            <h1
              className="text-2xl font-bold"
              style={{ fontFamily: 'var(--font-invitation-serif)' }}
            >
              Invitation introuvable
            </h1>
            <p className="mt-2 text-sm text-[#4A382B] leading-relaxed">
              {error ?? 'Aucune invitation ne correspond à ce lien.'}
            </p>
            {normalizedIdentifier && (
              <p className="mt-2 text-xs font-mono text-[#5B4333]/85 break-all">
                Code cherché : {normalizedIdentifier}
              </p>
            )}
          </div>
          {normalizedIdentifier && (
            <button
              type="button"
              onClick={() => setRetryTick((t) => t + 1)}
              className="inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#5B4333] px-5 py-2 text-xs font-medium text-white hover:bg-[#4A382B] cursor-pointer"
            >
              Réessayer
            </button>
          )}
        </div>
      </div>
    );
  }

  if (invitation.status === 'revoked') {
    return (
      <div className="min-h-screen bg-[#5B4333] flex items-center justify-center p-6">
        <div className="bg-[#EAE1D6] px-7 py-8 text-center text-[#111111] max-w-sm w-full shadow-2xl">
          <AlertCircle className="h-8 w-8 mx-auto text-[#B91C1C]" />
          <h1
            className="mt-3 text-2xl font-bold"
            style={{ fontFamily: 'var(--font-invitation-serif)' }}
          >
            Invitation annulée
          </h1>
          <p className="mt-2 text-sm text-[#4A382B] leading-relaxed">
            Cette invitation a été désactivée par l’agence organisatrice. Veuillez contacter les
            organisateurs en cas de question.
          </p>
        </div>
      </div>
    );
  }

  const hasPersonalInvitation = Boolean(
    invitation.invitationId &&
      invitation.publicToken &&
      !invitation.publicToken.startsWith('slug:'),
  );

  return (
    <InvitationTemplateDispatcher
      invitation={invitation}
      onSubmitRsvpAndDrinks={
        hasPersonalInvitation
          ? async (rsvpStatus, selectedDrinks, attendingCount, companionNames) => {
              await submitPublicRsvpAndDrinks({
                publicToken: invitation.publicToken,
                rsvpStatus,
                selectedDrinks,
                attendingCount,
                maxEntries: invitation.maxEntries,
                companionNames,
              });
              setInvitation((prev) =>
                prev
                  ? {
                      ...prev,
                      rsvpStatus,
                      selectedDrinks,
                      attendingCount,
                      companionNames: companionNames ?? prev.companionNames,
                    }
                  : prev,
              );
            }
          : undefined
      }
      onSubmitGuestbook={
        hasPersonalInvitation
          ? async (authorName, message) => {
              await submitPublicGuestbookMessage({
                invitation,
                authorName,
                message,
              });
            }
          : undefined
      }
    />
  );
};
