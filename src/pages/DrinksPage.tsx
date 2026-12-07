import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Wine } from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import {
  createDrinkOption,
  deleteDrinkOption,
  listDrinkOptions,
  listEvents,
  listPublicInvitationsByEvent,
  toggleDrinkOption,
} from '../services/studioService';
import type {
  CayoEventRecord,
  DrinkCategory,
  DrinkOptionRecord,
  PublicInvitationRecord,
} from '../types/domain';

const STANDARD_DRINKS_PRESET: Array<{ label: string; category: DrinkCategory }> = [
  { label: 'Coca', category: 'soft' },
  { label: 'Fanta', category: 'soft' },
  { label: 'Maltina', category: 'soft' },
  { label: 'Energie Malt', category: 'soft' },
  { label: 'Vitalo', category: 'soft' },
  { label: 'Sprite', category: 'soft' },
  { label: 'Eau', category: 'soft' },
  { label: 'Nkoy', category: 'alcohol' },
  { label: 'Likofi', category: 'alcohol' },
  { label: 'Tembo', category: 'alcohol' },
  { label: 'Beaufort', category: 'alcohol' },
  { label: 'Heineken', category: 'alcohol' },
  { label: 'Castel', category: 'alcohol' },
  { label: 'Turbo', category: 'alcohol' },
];

export const DrinksPage: React.FC = () => {
  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [drinks, setDrinks] = useState<DrinkOptionRecord[]>([]);
  const [pubInvitations, setPubInvitations] = useState<PublicInvitationRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loadingDrinks, setLoadingDrinks] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [label, setLabel] = useState('');
  const [category, setCategory] = useState<DrinkCategory>('soft');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) setSelectedEventId(list[0].id);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de charger les événements.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
  }, []);

  const loadData = async (eventId: string, options?: { silent?: boolean }) => {
    if (!eventId) return;
    if (!options?.silent) {
      setLoadingDrinks(true);
    }
    try {
      const [drinkList, pubList] = await Promise.all([
        listDrinkOptions(eventId),
        listPublicInvitationsByEvent(eventId),
      ]);
      setDrinks(drinkList);
      setPubInvitations(pubList);
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Erreur de chargement des boissons.');
      }
    } finally {
      if (!options?.silent) {
        setLoadingDrinks(false);
      }
    }
  };

  useEffect(() => {
    if (selectedEventId) void loadData(selectedEventId);
  }, [selectedEventId]);

  useSupabaseRealtimeSync({
    channelKey: `drinks:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [
          { table: 'drink_options', filter: `event_id=eq.${selectedEventId}` },
          { table: 'invitations', filter: `event_id=eq.${selectedEventId}` },
        ]
      : [],
    onSync: () => loadData(selectedEventId, { silent: true }),
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEvent || label.trim().length < 2) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await createDrinkOption({ event: currentEvent, label, category });
      setLabel('');
      setSuccess('Boisson ajoutée au catalogue et synchronisée.');
      await loadData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPreset = async () => {
    if (!currentEvent) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const existingLabels = new Set(drinks.map((d) => d.label.toLowerCase()));
      const missing = STANDARD_DRINKS_PRESET.filter(
        (d) => !existingLabels.has(d.label.toLowerCase()),
      );
      for (const item of missing) {
        await createDrinkOption({
          event: currentEvent,
          label: item.label,
          category: item.category,
        });
      }
      setSuccess(`${missing.length} boissons classiques ajoutées au catalogue.`);
      await loadData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ajout du catalogue.');
    } finally {
      setSaving(false);
    }
  };

  // Calcul des préférences réelles sélectionnées par les invités
  const drinkTally = new Map<string, number>();
  pubInvitations.forEach((inv) => {
    (inv.selectedDrinks ?? []).forEach((d) => {
      drinkTally.set(d, (drinkTally.get(d) ?? 0) + 1);
    });
  });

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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wine className="h-4 w-4 text-[#6B35C4]" />
                <h2 className="text-sm font-semibold text-[#111115]">Ajouter une boisson</h2>
              </div>
              {drinks.length === 0 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAddPreset()}
                  className="text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
                >
                  Charger carte standard
                </button>
              )}
            </div>

            <form onSubmit={(e) => void handleAdd(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Nom de la boisson *
                </label>
                <input
                  type="text"
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="ex. Jus de mangue, Champagne..."
                  className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">Catégorie</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DrinkCategory)}
                  className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                >
                  <option value="soft">Boissons non alcoolisées</option>
                  <option value="alcohol">Boissons alcoolisées</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{saving ? 'Ajout...' : 'Ajouter au catalogue'}</span>
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
            <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111115]">
                Carte des boissons & Préférences invités ({drinks.length})
              </h3>
            </div>

            {loadingDrinks ? (
              <div className="p-8 text-center text-xs text-[#5A5766]">Chargement...</div>
            ) : drinks.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5A5766] space-y-3">
                <p>Aucune boisson configurée pour cet événement.</p>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleAddPreset()}
                  className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-4 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] cursor-pointer"
                >
                  Importer la carte classique (Coca, Fanta, Nkoy, Tembo...)
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Boisson</th>
                      <th className="px-4 py-3 font-medium">Catégorie</th>
                      <th className="px-4 py-3 font-medium text-right">Choix invités</th>
                      <th className="px-4 py-3 font-medium">Visible</th>
                      <th className="px-5 py-3 text-right font-medium">Suppr.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E3EE]">
                    {drinks.map((d) => (
                      <tr key={d.id}>
                        <td className="px-5 py-3 font-medium text-[#111115]">{d.label}</td>
                        <td className="px-4 py-3 text-[#5A5766]">
                          {d.category === 'soft' ? 'Sans alcool' : 'Alcoolisée'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-[#111115]">
                          {drinkTally.get(d.label) ?? 0}
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleDrinkOption(d.id, currentEvent.id, !d.isActive).then(
                                () => loadData(currentEvent.id),
                              )
                            }
                            className={`text-xs font-medium cursor-pointer ${
                              d.isActive ? 'text-[#16A34A]' : 'text-[#757184]'
                            }`}
                          >
                            {d.isActive ? 'Active' : 'Masquée'}
                          </button>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void deleteDrinkOption(d.id, currentEvent.id).then(() =>
                                loadData(currentEvent.id),
                              )
                            }
                            aria-label={`Supprimer ${d.label}`}
                            className="p-1.5 text-[#8E899B] hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
