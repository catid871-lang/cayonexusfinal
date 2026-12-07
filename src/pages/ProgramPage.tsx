import React, { useEffect, useState } from 'react';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import {
  createProgramItem,
  deleteProgramItem,
  listEvents,
  listProgramItems,
} from '../services/studioService';
import type { CayoEventRecord, ProgramItemRecord } from '../types/domain';

export const ProgramPage: React.FC = () => {
  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [items, setItems] = useState<ProgramItemRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingItems, setLoadingItems] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [timeLabel, setTimeLabel] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement des événements.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
  }, []);

  const loadItems = async (eventId: string, options?: { silent?: boolean }) => {
    if (!eventId) return;
    if (!options?.silent) {
      setLoadingItems(true);
    }
    try {
      const data = await listProgramItems(eventId);
      setItems(data);
      setSortOrder(data.length + 1);
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Impossible de charger le programme.');
      }
    } finally {
      if (!options?.silent) {
        setLoadingItems(false);
      }
    }
  };

  useEffect(() => {
    if (selectedEventId) void loadItems(selectedEventId);
  }, [selectedEventId]);

  useSupabaseRealtimeSync({
    channelKey: `program:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [{ table: 'program_items', filter: `event_id=eq.${selectedEventId}` }]
      : [],
    onSync: () => loadItems(selectedEventId, { silent: true }),
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEvent) return;
    setError(null);
    setSuccess(null);

    if (title.trim().length < 2 || timeLabel.trim().length < 2) {
      setError('Veuillez saisir l’horaire et l’intitulé de l’étape.');
      return;
    }

    setSaving(true);
    try {
      await createProgramItem({
        event: currentEvent,
        title,
        timeLabel,
        description,
        sortOrder,
      });
      setTitle('');
      setTimeLabel('');
      setDescription('');
      setSuccess('Étape ajoutée au programme et synchronisée sur les invitations.');
      await loadItems(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (itemId: string) => {
    if (!currentEvent) return;
    setError(null);
    try {
      await deleteProgramItem(itemId, currentEvent.id);
      setSuccess('Étape supprimée du programme.');
      await loadItems(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la suppression.');
    }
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
      {success && (
        <FeedbackBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {currentEvent && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-[#6B35C4]" />
              <h2 className="text-sm font-semibold text-[#111115]">Ajouter une étape horaire</h2>
            </div>

            <form onSubmit={(e) => void handleAdd(e)} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Horaire *
                  </label>
                  <input
                    type="text"
                    required
                    value={timeLabel}
                    onChange={(e) => setTimeLabel(e.target.value)}
                    placeholder="ex. 19h00"
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">Ordre</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Intitulé de l’étape *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="ex. Entrée des mariés & Cocktail"
                  className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Détails (optionnel)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Salle, protocole, tenue ou indication..."
                  className="w-full rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{saving ? 'Ajout...' : 'Ajouter au programme'}</span>
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
            <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111115]">
                Déroulé chronologique ({items.length})
              </h3>
            </div>

            {loadingItems ? (
              <div className="p-8 text-center text-xs text-[#5A5766]">Chargement...</div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5A5766]">
                Aucune étape définie pour cet événement. Ajoutez des horaires pour les afficher sur
                les invitations numériques.
              </div>
            ) : (
              <div className="divide-y divide-[#E6E3EE]">
                {items.map((item) => (
                  <div key={item.id} className="p-4 flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3">
                      <span className="font-mono text-xs font-semibold text-[#6B35C4] tabular-nums pt-0.5 whitespace-nowrap">
                        #{item.sortOrder} · {item.timeLabel}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#111115]">{item.title}</p>
                        {item.description && (
                          <p className="mt-0.5 text-xs text-[#5A5766]">{item.description}</p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id)}
                      aria-label={`Supprimer ${item.title}`}
                      className="p-2 text-[#8E899B] hover:text-[#DC2626] transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
