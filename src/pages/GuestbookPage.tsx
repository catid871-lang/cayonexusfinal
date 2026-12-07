import React, { useEffect, useState } from 'react';
import { BookOpen, Download, Eye, EyeOff } from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { formatDateTimeFr } from '../lib/utils';
import {
  listEvents,
  listGuestbookMessages,
  toggleGuestbookVisibility,
} from '../services/studioService';
import type { CayoEventRecord, GuestbookMessageRecord } from '../types/domain';

export const GuestbookPage: React.FC = () => {
  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [messages, setMessages] = useState<GuestbookMessageRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
  }, []);

  const loadMessages = async (eventId: string, options?: { silent?: boolean }) => {
    if (!eventId) return;
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const list = await listGuestbookMessages(eventId);
      setMessages(list);
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Impossible de charger les messages.');
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (selectedEventId) void loadMessages(selectedEventId);
  }, [selectedEventId]);

  useSupabaseRealtimeSync({
    channelKey: `guestbook:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [{ table: 'guestbook_messages', filter: `event_id=eq.${selectedEventId}` }]
      : [],
    onSync: () => loadMessages(selectedEventId, { silent: true }),
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);

  const handleExportTxt = () => {
    if (!currentEvent || messages.length === 0) return;
    const lines = messages
      .filter((m) => m.isVisible)
      .map(
        (m) =>
          `— ${m.authorName} (${formatDateTimeFr(m.createdAt)})\n${m.message}\n`,
      );
    const content = `LIVRE D'OR — ${currentEvent.coupleNames || currentEvent.title}\n\n${lines.join('\n')}`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `livre-dor-${currentEvent.publicSlug}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <EventSelectorBar
        events={events}
        selectedEventId={selectedEventId}
        onSelectEvent={setSelectedEventId}
        loading={loadingEvents}
      />

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      {currentEvent && (
        <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
          <div className="border-b border-[#E6E3EE] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <BookOpen className="h-4 w-4 text-[#6B35C4]" />
              <div>
                <h2 className="text-sm font-semibold text-[#111115]">
                  Messages du livre d’or ({messages.length})
                </h2>
                <p className="text-xs text-[#5A5766]">
                  Modérez et exportez les vœux laissés par vos invités depuis leur invitation.
                </p>
              </div>
            </div>

            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleExportTxt}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter souvenir (.txt)</span>
              </button>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-[#5A5766]">Chargement...</div>
          ) : messages.length === 0 ? (
            <div className="p-10 text-center text-xs text-[#5A5766]">
              Aucun message enregistré pour cet événement pour le moment.
            </div>
          ) : (
            <div className="divide-y divide-[#E6E3EE]">
              {messages.map((msg) => (
                <article key={msg.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex items-center gap-2 text-xs text-[#5A5766]">
                      <span className="font-semibold text-[#111115]">{msg.authorName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDateTimeFr(msg.createdAt)}</span>
                      {!msg.isVisible && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#DC2626] font-medium">Masqué</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[#111115] leading-relaxed whitespace-pre-line">
                      {msg.message}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      void toggleGuestbookVisibility(msg.id, !msg.isVisible).then(() =>
                        loadMessages(currentEvent.id),
                      )
                    }
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] px-3 py-1.5 text-xs font-medium text-[#5A5766] hover:border-[#6B35C4] hover:text-[#111115] shrink-0 cursor-pointer"
                  >
                    {msg.isVisible ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" />
                        <span>Masquer</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" />
                        <span>Rendre visible</span>
                      </>
                    )}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
