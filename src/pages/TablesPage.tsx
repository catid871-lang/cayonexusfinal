import React, { useEffect, useState } from 'react';
import { Plus, Table2, Trash2 } from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import {
  assignGuestTable,
  createSeatingTable,
  deleteSeatingTable,
  listEvents,
  listGuestsByEvent,
  listInvitationsByEvent,
  listSeatingTables,
} from '../services/studioService';
import type {
  CayoEventRecord,
  GuestRecord,
  InvitationRecord,
  SeatingTableRecord,
} from '../types/domain';

export const TablesPage: React.FC = () => {
  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState('');
  const [tables, setTables] = useState<SeatingTableRecord[]>([]);
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(10);
  const [zone, setZone] = useState('');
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

  const loadData = async (eventId: string, options?: { silent?: boolean }) => {
    if (!eventId) return;
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const [tblList, gstList, invList] = await Promise.all([
        listSeatingTables(eventId),
        listGuestsByEvent(eventId),
        listInvitationsByEvent(eventId),
      ]);
      setTables(tblList);
      setGuests(gstList);
      setInvitations(invList);
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Impossible de charger le plan de table.');
      }
    } finally {
      if (!options?.silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (selectedEventId) void loadData(selectedEventId);
  }, [selectedEventId]);

  useSupabaseRealtimeSync({
    channelKey: `tables:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [
          { table: 'seating_tables', filter: `event_id=eq.${selectedEventId}` },
          { table: 'guests' },
          { table: 'invitations', filter: `event_id=eq.${selectedEventId}` },
        ]
      : [],
    onSync: () => loadData(selectedEventId, { silent: true }),
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);
  const invById = new Map(invitations.map((i) => [i.id, i]));
  const tableById = new Map(tables.map((t) => [t.id, t]));

  const handleCreateTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEvent || !name.trim()) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      await createSeatingTable({ event: currentEvent, name, capacity, zone });
      setName('');
      setZone('');
      setSuccess('Table ajoutée au plan de salle.');
      await loadData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création de la table.');
    } finally {
      setSaving(false);
    }
  };

  const handleAssignGuest = async (guest: GuestRecord, nextTableId: string) => {
    if (!currentEvent) return;
    setError(null);
    setSuccess(null);
    const inv = invById.get(guest.invitationId);
    const tbl = tableById.get(nextTableId);
    try {
      await assignGuestTable({
        guestId: guest.id,
        invitationId: guest.invitationId,
        publicToken: inv?.publicToken ?? '',
        tableId: nextTableId,
        tableName: tbl?.name ?? '',
      });
      setSuccess(
        tbl
          ? `${guest.fullName} affecté(e) à ${tbl.name}.`
          : `Table retirée pour ${guest.fullName}.`,
      );
      await loadData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’affectation.');
    }
  };

  // Calcul des places occupées par tableId (en prenant en compte maxEntries de l'invitation)
  const occupiedByTable = new Map<string, number>();
  guests.forEach((g) => {
    if (!g.tableId) return;
    const inv = invById.get(g.invitationId);
    const seats = inv ? inv.maxEntries : 1;
    occupiedByTable.set(g.tableId, (occupiedByTable.get(g.tableId) ?? 0) + seats);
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
          {/* Création de table */}
          <section className="lg:col-span-4 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Table2 className="h-4 w-4 text-[#6B35C4]" />
              <h2 className="text-sm font-semibold text-[#111115]">Créer une table</h2>
            </div>

            <form onSubmit={(e) => void handleCreateTable(e)} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Nom ou numéro de table *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="ex. Table Diamant / VIP 1"
                  className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Capacité (places)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Zone (optionnel)
                  </label>
                  <input
                    type="text"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    placeholder="ex. Carré d'honneur"
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{saving ? 'Ajout...' : 'Ajouter la table'}</span>
              </button>
            </form>

            {/* Liste des tables avec occupation */}
            <div className="border-t border-[#E6E3EE] pt-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#111115]">
                Tables configurées ({tables.length})
              </p>
              {tables.length === 0 ? (
                <p className="text-xs text-[#5A5766]">Aucune table créée.</p>
              ) : (
                tables.map((t) => {
                  const occ = occupiedByTable.get(t.id) ?? 0;
                  const full = occ > t.capacity;
                  return (
                    <div
                      key={t.id}
                      className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111115] truncate">{t.name}</p>
                        <p className="text-[11px] text-[#5A5766]">
                          {t.zone ? `${t.zone} · ` : ''}
                          <span
                            className={`font-mono tabular-nums font-medium ${
                              full ? 'text-[#DC2626]' : 'text-[#111115]'
                            }`}
                          >
                            {occ}/{t.capacity} places
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteSeatingTable(t.id).then(() => loadData(currentEvent.id))
                        }
                        aria-label={`Supprimer ${t.name}`}
                        className="p-1.5 text-[#8E899B] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Affectation rapide des invités aux tables */}
          <section className="lg:col-span-8 rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
            <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#111115]">
                Répartition des invités par table ({guests.length})
              </h3>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-[#5A5766]">Chargement...</div>
            ) : guests.length === 0 ? (
              <div className="p-10 text-center text-xs text-[#5A5766]">
                Aucun invité enregistré pour cet événement. Créez des invitations dans le module
                Invités pour les placer aux tables.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Invité</th>
                      <th className="px-4 py-3 font-medium">Format</th>
                      <th className="px-4 py-3 font-medium">Places</th>
                      <th className="px-5 py-3 font-medium">Table attribuée</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6E3EE]">
                    {guests.map((g) => {
                      const inv = invById.get(g.invitationId);
                      return (
                        <tr key={g.id}>
                          <td className="px-5 py-3 font-medium text-[#111115]">{g.fullName}</td>
                          <td className="px-4 py-3 text-[#5A5766] capitalize">
                            {inv?.invitationType ?? 'solo'}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-[#111115]">
                            {inv?.maxEntries ?? 1}
                          </td>
                          <td className="px-5 py-3">
                            <select
                              value={g.tableId ?? ''}
                              onChange={(e) => void handleAssignGuest(g, e.target.value)}
                              aria-label={`Table de ${g.fullName}`}
                              className="min-h-[36px] rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs"
                            >
                              <option value="">Placement libre (non assigné)</option>
                              {tables.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.name} ({occupiedByTable.get(t.id) ?? 0}/{t.capacity})
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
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
