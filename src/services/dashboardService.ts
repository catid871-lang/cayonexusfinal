import { requireSupabaseClient } from '../lib/supabase/client';
import { listAllAuditLogs, listEvents } from './studioService';
import type {
  AuditLogItem,
  BlueprintCollectionSpec,
  DashboardMetrics,
  SystemHealthResponse,
} from '../types/domain';

export async function fetchDashboardMetrics(): Promise<DashboardMetrics> {
  const supabase = requireSupabaseClient();
  const events = await listEvents();

  let publishedEventsCount = 0;
  let draftEventsCount = 0;
  let archivedEventsCount = 0;

  for (const ev of events) {
    if (ev.status === 'published') publishedEventsCount += 1;
    else if (ev.status === 'archived') archivedEventsCount += 1;
    else if (ev.status === 'draft') draftEventsCount += 1;
  }

  const recentEvents: DashboardMetrics['recentEvents'] = [...events]
    .sort((a, b) => (b.eventDate ?? '').localeCompare(a.eventDate ?? ''))
    .slice(0, 5)
    .map((ev) => ({
      id: ev.id,
      title: ev.title || 'Événement',
      eventDate: ev.eventDate ?? '',
      status: ev.status,
      venueName: ev.venueName ?? '',
    }));

  const eventIds = events.map((e) => e.id).filter(Boolean);
  let invitationsMetricsAvailable = true;
  let invitationsCount = 0;
  let guestsCount = 0;
  let validatedEntriesCount = 0;
  let confirmedCount = 0;
  let declinedCount = 0;
  let pendingCount = 0;
  let totalAuthorizedPlaces = 0;
  let confirmedPlacesCount = 0;

  if (eventIds.length > 0) {
    const { data: invRows, error: invErr } = await supabase
      .from('invitations')
      .select('id, max_entries, validated_entries, rsvp_status, metadata')
      .in('event_id', eventIds);

    if (invErr) {
      invitationsMetricsAvailable = false;
    } else if (Array.isArray(invRows)) {
      invitationsCount = invRows.length;
      const invIds: string[] = [];

      for (const row of invRows as Array<Record<string, unknown>>) {
        if (typeof row.id === 'string') invIds.push(row.id);
        const maxEntries =
          typeof row.max_entries === 'number' && Number.isFinite(row.max_entries)
            ? Math.max(1, row.max_entries)
            : 1;
        const validated =
          typeof row.validated_entries === 'number' && Number.isFinite(row.validated_entries)
            ? Math.max(0, row.validated_entries)
            : 0;
        const rsvp = String(row.rsvp_status ?? 'pending');
        const meta =
          typeof row.metadata === 'object' && row.metadata !== null && !Array.isArray(row.metadata)
            ? (row.metadata as Record<string, unknown>)
            : {};
        const attendingCount =
          typeof meta.attendingCount === 'number' && Number.isFinite(meta.attendingCount)
            ? Math.max(0, meta.attendingCount)
            : maxEntries;

        totalAuthorizedPlaces += maxEntries;
        validatedEntriesCount += validated;

        if (rsvp === 'confirmed') {
          confirmedCount += 1;
          confirmedPlacesCount += attendingCount;
        } else if (rsvp === 'declined') {
          declinedCount += 1;
        } else {
          pendingCount += 1;
        }
      }

      if (invIds.length > 0) {
        const { count, error: guestErr } = await supabase
          .from('guests')
          .select('id', { count: 'exact', head: true })
          .in('invitation_id', invIds);

        if (!guestErr && typeof count === 'number') {
          guestsCount = count;
        } else {
          guestsCount = invitationsCount;
        }
      }
    }
  }

  const confirmationRate =
    invitationsCount > 0 ? Math.round((confirmedCount / invitationsCount) * 100) : 0;
  const participationRate =
    totalAuthorizedPlaces > 0
      ? Math.min(100, Math.round((validatedEntriesCount / totalAuthorizedPlaces) * 100))
      : 0;

  return {
    eventsCount: events.length,
    publishedEventsCount,
    draftEventsCount,
    archivedEventsCount,
    invitationsMetricsAvailable,
    invitationsCount,
    guestsCount,
    validatedEntriesCount,
    confirmedCount,
    declinedCount,
    pendingCount,
    totalAuthorizedPlaces,
    confirmedPlacesCount,
    confirmationRate,
    participationRate,
    recentEvents,
    hasAnyData: events.length > 0 || invitationsCount > 0,
  };
}

export async function fetchRecentAuditLogs(maxItems = 8): Promise<AuditLogItem[]> {
  return listAllAuditLogs(maxItems);
}

export async function fetchServerHealth(): Promise<SystemHealthResponse> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error('Impossible de joindre le serveur API Node.js.');
  }
  return (await response.json()) as SystemHealthResponse;
}

export async function fetchArchitectureBlueprint(): Promise<{
  collectionsCount: number;
  collections: BlueprintCollectionSpec[];
}> {
  const supabase = requireSupabaseClient();
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session?.access_token) {
    throw new Error('Authentification Supabase requise.');
  }

  const response = await fetch('/api/architecture/schema', {
    headers: {
      Authorization: `Bearer ${sessionData.session.access_token}`,
    },
  });
  if (!response.ok) {
    throw new Error('Impossible de charger la documentation de structure.');
  }
  return (await response.json()) as {
    collectionsCount: number;
    collections: BlueprintCollectionSpec[];
  };
}
