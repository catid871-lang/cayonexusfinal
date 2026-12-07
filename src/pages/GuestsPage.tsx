import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Check,
  Copy,
  Eye,
  ExternalLink,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { EventSelectorBar } from '../components/EventSelectorBar';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { WhatsAppShareButton } from '../components/WhatsAppShareButton';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import {
  buildInvitationMessage,
  buildInvitationShareUrl,
  buildWhatsAppShareUrl,
  checkInvitationMessageReadiness,
} from '../lib/whatsappInvitation';
import {
  createInvitationWithGuest,
  listCompanionsByEvent,
  listEvents,
  listGuestsByEvent,
  listInvitationsByEvent,
  listPublicInvitationsByEvent,
  listSeatingTables,
  syncEventSnapshotsToPublicInvitations,
} from '../services/studioService';
import {
  RSVP_STATUS_LABELS,
  type CayoEventRecord,
  type CompanionRecord,
  type GuestRecord,
  type InvitationRecord,
  type InvitationType,
  type PublicInvitationRecord,
  type RsvpStatus,
  type SeatingTableRecord,
} from '../types/domain';

export const GuestsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialEventId = searchParams.get('eventId') || '';

  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(initialEventId);
  const [guests, setGuests] = useState<GuestRecord[]>([]);
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [pubInvitations, setPubInvitations] = useState<PublicInvitationRecord[]>([]);
  const [companions, setCompanions] = useState<CompanionRecord[]>([]);
  const [tables, setTables] = useState<SeatingTableRecord[]>([]);

  const [loadingEvents, setLoadingEvents] = useState(true);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState<'all' | RsvpStatus>('all');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [previewMessageModal, setPreviewMessageModal] = useState<{
    guestName: string;
    phone?: string;
    message: string;
    whatsappHref: string;
  } | null>(null);
  const syncedCoverEventIdsRef = useRef<Set<string>>(new Set());

  // Formulaire nouvel invité + invitation unique
  const [showForm, setShowForm] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [invitationType, setInvitationType] = useState<InvitationType>('solo');
  const [maxEntries, setMaxEntries] = useState(1);
  const [tableId, setTableId] = useState('');
  const [companionsText, setCompanionsText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadEvents = async () => {
      setLoadingEvents(true);
      try {
        const list = await listEvents();
        setEvents(list);
        if (list.length > 0) {
          const match = list.find((e) => e.id === initialEventId) ?? list[0];
          setSelectedEventId(match.id);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Impossible de charger les événements.');
      } finally {
        setLoadingEvents(false);
      }
    };
    void loadEvents();
  }, [initialEventId]);

  const loadData = async (eventId: string, options?: { silent?: boolean }) => {
    if (!eventId) return;
    if (!options?.silent) {
      setLoading(true);
    }
    try {
      const [gList, iList, pList, cList, tList] = await Promise.all([
        listGuestsByEvent(eventId),
        listInvitationsByEvent(eventId),
        listPublicInvitationsByEvent(eventId),
        listCompanionsByEvent(eventId),
        listSeatingTables(eventId),
      ]);
      setGuests(gList);
      setInvitations(iList);
      setPubInvitations(pList);
      setCompanions(cList);
      setTables(tList);
    } catch (err) {
      if (!options?.silent) {
        setError(err instanceof Error ? err.message : 'Erreur lors du chargement des invités.');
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
    channelKey: `guests:${selectedEventId || 'none'}`,
    enabled: Boolean(selectedEventId),
    tables: selectedEventId
      ? [
          { table: 'invitations', filter: `event_id=eq.${selectedEventId}` },
          { table: 'guests' },
          { table: 'companions' },
          { table: 'seating_tables', filter: `event_id=eq.${selectedEventId}` },
        ]
      : [],
    onSync: () => loadData(selectedEventId, { silent: true }),
  });

  const currentEvent = events.find((e) => e.id === selectedEventId);
  const invById = new Map(invitations.map((i) => [i.id, i]));
  const pubByToken = new Map(pubInvitations.map((p) => [p.publicToken, p]));
  const tableById = new Map(tables.map((t) => [t.id, t]));

  useEffect(() => {
    if (!currentEvent || !currentEvent.coverPhoto || pubInvitations.length === 0) return;
    if (syncedCoverEventIdsRef.current.has(currentEvent.id)) return;
    const needsSync = pubInvitations.some(
      (p) =>
        p.eventSnapshot?.coverPhoto !== currentEvent.coverPhoto ||
        !p.eventSnapshot?.coverOgSignedUrl,
    );
    if (!needsSync) {
      syncedCoverEventIdsRef.current.add(currentEvent.id);
      return;
    }
    syncedCoverEventIdsRef.current.add(currentEvent.id);
    void syncEventSnapshotsToPublicInvitations(currentEvent.id)
      .then(() => listPublicInvitationsByEvent(currentEvent.id))
      .then((refreshed) => setPubInvitations(refreshed))
      .catch(() => undefined);
  }, [currentEvent, pubInvitations]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentEvent) return;
    setError(null);
    setSuccess(null);

    if (fullName.trim().length < 2) {
      setError('Veuillez saisir le nom complet de l’invité.');
      return;
    }

    const companionNames = companionsText
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length >= 2);

    const selectedTable = tableById.get(tableId);

    setSaving(true);
    try {
      const created = await createInvitationWithGuest({
        event: currentEvent,
        fullName,
        phone,
        invitationType,
        maxEntries: invitationType === 'solo' ? 1 : invitationType === 'couple' ? 2 : maxEntries,
        tableId: tableId || undefined,
        tableName: selectedTable?.name || '',
        companionNames,
      });
      setSuccess(
        `Invité « ${fullName.trim()} » et invitation unique créés (Code secours : ${created.shortCode}).`,
      );
      setFullName('');
      setPhone('');
      setCompanionsText('');
      setTableId('');
      setShowForm(false);
      await loadData(currentEvent.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async (guestId: string, token: string) => {
    const url = buildInvitationShareUrl({
      origin: window.location.origin,
      publicToken: token,
      event: currentEvent,
    });
    await navigator.clipboard.writeText(url);
    setCopiedId(guestId);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const coupleNamesMissing = !(currentEvent?.coupleNames ?? '').trim();

  const buildGuestInvitationMessage = (
    guest: GuestRecord,
    inv: InvitationRecord,
  ) => {
    const link = buildInvitationShareUrl({
      origin: window.location.origin,
      publicToken: inv.publicToken,
      event: currentEvent,
    });
    const coupleNames = currentEvent?.coupleNames ?? '';
    const readiness = checkInvitationMessageReadiness({ coupleNames, link });
    const message = readiness.ready
      ? buildInvitationMessage({
          guestName: guest.fullName,
          coupleNames,
          link,
        })
      : '';
    return { message, readiness };
  };

  const handleCopyPersonalizedMessage = async (guestId: string, message: string) => {
    if (!message) return;
    await navigator.clipboard.writeText(message);
    setCopiedMsgId(guestId);
    setTimeout(() => setCopiedMsgId(null), 2000);
  };

  const filtered = guests.filter((g) => {
    const inv = invById.get(g.invitationId);
    const pub = inv ? pubByToken.get(inv.publicToken) : undefined;
    const effectiveRsvp = pub?.rsvpStatus ?? inv?.rsvpStatus ?? g.rsvpStatus;
    if (rsvpFilter !== 'all' && effectiveRsvp !== rsvpFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      g.fullName.toLowerCase().includes(q) ||
      (g.phone ?? '').toLowerCase().includes(q) ||
      (inv?.shortCode ?? '').toLowerCase().includes(q)
    );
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
        <>
          <section className="rounded-xl border border-[#E6E3EE] bg-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#F3EEFC] text-[#6B35C4]">
                <Users className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-base font-semibold text-[#111115]">
                  Invités et liens d’invitation
                </h2>
                <p className="text-xs text-[#5A5766]">
                  Chaque invité dispose d’un lien unique sécurisé, d’un QR pass et d’un partage WhatsApp guidé.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer whitespace-nowrap shrink-0"
            >
              {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              <span>{showForm ? 'Fermer' : 'Ajouter un invité'}</span>
            </button>
          </section>

          {showForm && (
            <section className="rounded-xl border border-[#E6E3EE] bg-white p-6">
              <h3 className="text-sm font-semibold text-[#111115] mb-4">
                Nouvel invité & Génération d’invitation unique
              </h3>

              <form onSubmit={(e) => void handleCreate(e)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Nom affiché sur le carton *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="ex. M. & Mme Ilunga"
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Numéro WhatsApp (optionnel)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+243 81 000 0000"
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Format d’invitation
                  </label>
                  <select
                    value={invitationType}
                    onChange={(e) => {
                      const t = e.target.value as InvitationType;
                      setInvitationType(t);
                      setMaxEntries(t === 'solo' ? 1 : t === 'couple' ? 2 : 4);
                    }}
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                  >
                    <option value="solo">Solo (1 place)</option>
                    <option value="couple">Couple (2 places)</option>
                    <option value="group">Groupe / Famille</option>
                  </select>
                </div>

                {invitationType === 'group' && (
                  <div>
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Nombre maximal d’entrées
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={20}
                      value={maxEntries}
                      onChange={(e) => setMaxEntries(Number(e.target.value))}
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm tabular-nums"
                    />
                  </div>
                )}

                <div className={invitationType === 'group' ? 'md:col-span-2' : ''}>
                  <label className="block text-xs font-medium text-[#111115] mb-1">
                    Table de réception (optionnel)
                  </label>
                  <select
                    value={tableId}
                    onChange={(e) => setTableId(e.target.value)}
                    className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Placement libre (à attribuer plus tard)</option>
                    {tables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.capacity} places)
                      </option>
                    ))}
                  </select>
                </div>

                {invitationType !== 'solo' && (
                  <div className="md:col-span-2">
                    <label className="block text-xs font-medium text-[#111115] mb-1">
                      Accompagnateurs (séparés par une virgule, optionnel)
                    </label>
                    <input
                      type="text"
                      value={companionsText}
                      onChange={(e) => setCompanionsText(e.target.value)}
                      placeholder="ex. Nadine Ilunga, Junior Ilunga"
                      className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm"
                    />
                  </div>
                )}

                <div className="md:col-span-2 flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-4 py-2 text-xs font-medium cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="min-h-[40px] rounded-lg bg-[#6B35C4] px-5 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Génération...' : 'Créer l’invité et son lien'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {coupleNamesMissing && (
            <FeedbackBanner
              variant="info"
              message="Noms des mariés manquants : renseignez le champ « Noms des mariés » dans l’événement pour activer l’envoi et la copie du message d’invitation."
            />
          )}

          {/* Liste des invités */}
          <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-[#E6E3EE] px-5 py-4">
              <div className="flex items-center gap-1 p-1 bg-[#F8F7FA] rounded-lg w-fit">
                {(['all', 'pending', 'confirmed', 'declined'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setRsvpFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      rsvpFilter === st
                        ? 'bg-white text-[#111115] shadow-sm'
                        : 'text-[#5A5766] hover:text-[#111115]'
                    }`}
                  >
                    {st === 'all' ? 'Tous' : RSVP_STATUS_LABELS[st]}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64">
                <Search className="h-3.5 w-3.5 text-[#8E899B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher nom, code..."
                  className="w-full rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] pl-8 pr-3 py-2 text-xs focus:bg-white focus:outline-none focus:border-[#6B35C4]"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Invité & Accompagnateurs</th>
                    <th className="px-4 py-3 font-medium">Format / Places</th>
                    <th className="px-4 py-3 font-medium">Table</th>
                    <th className="px-4 py-3 font-medium">RSVP & Boissons</th>
                    <th className="px-5 py-3 text-right font-medium">Partage & Lien</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E3EE]">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-[#5A5766]">
                        Chargement des invités...
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-10 text-center text-[#5A5766]">
                        Aucun invité pour cet événement. Cliquez sur « Ajouter un invité » pour
                        générer une invitation personnalisée.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((guest) => {
                      const inv = invById.get(guest.invitationId);
                      const pub = inv ? pubByToken.get(inv.publicToken) : undefined;
                      const tbl = guest.tableId ? tableById.get(guest.tableId) : undefined;
                      const guestCompanions = companions.filter(
                        (c) => c.invitationId === guest.invitationId,
                      );
                      const effectiveRsvp = pub?.rsvpStatus ?? inv?.rsvpStatus ?? guest.rsvpStatus;
                      const selectedDrinks = pub?.selectedDrinks ?? [];

                      const resolvedTableName = tbl?.name || inv?.tableName || pub?.tableName || '';
                      const { message: personalizedMessage, readiness } = inv
                        ? buildGuestInvitationMessage(guest, inv)
                        : {
                            message: '',
                            readiness: checkInvitationMessageReadiness({
                              coupleNames: currentEvent?.coupleNames,
                              link: '',
                            }),
                          };
                      const whatsappHref = readiness.ready
                        ? buildWhatsAppShareUrl(guest.phone, personalizedMessage)
                        : '';

                      return (
                        <tr key={guest.id} className="hover:bg-[#F8F7FA]/70">
                          <td className="px-5 py-3">
                            <p className="font-semibold text-[#111115]">{guest.fullName}</p>
                            {guestCompanions.length > 0 && (
                              <p className="text-[11px] text-[#5A5766]">
                                +{guestCompanions.map((c) => c.fullName).join(', ')}
                              </p>
                            )}
                            {guest.phone && (
                              <p className="text-[11px] font-mono text-[#757184]">{guest.phone}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[#5A5766]">
                            <span className="capitalize">{inv?.invitationType ?? 'solo'}</span> ·{' '}
                            <span className="font-mono tabular-nums text-[#111115]">
                              {inv?.validatedEntries ?? 0}/{inv?.maxEntries ?? 1}
                            </span>
                            {inv && (
                              <p className="font-mono text-[11px] text-[#6B35C4]">
                                {inv.shortCode}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-[#5A5766]">
                            {resolvedTableName || 'Placement libre'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-medium ${
                                effectiveRsvp === 'confirmed'
                                  ? 'text-[#16A34A]'
                                  : effectiveRsvp === 'declined'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#D97706]'
                              }`}
                            >
                              {RSVP_STATUS_LABELS[effectiveRsvp]}
                            </span>
                            {selectedDrinks.length > 0 && (
                              <p className="text-[11px] text-[#5A5766] mt-0.5 max-w-[200px] truncate">
                                {selectedDrinks.join(', ')}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3 text-right">
                            {inv && (
                              <div className="inline-flex flex-wrap items-center justify-end gap-2">
                                <button
                                  type="button"
                                  disabled={!readiness.ready}
                                  onClick={() =>
                                    setPreviewMessageModal({
                                      guestName: guest.fullName,
                                      phone: guest.phone,
                                      message: personalizedMessage,
                                      whatsappHref,
                                    })
                                  }
                                  title={
                                    readiness.reason ||
                                    'Voir le message WhatsApp unique de cet invité'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Message</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={!readiness.ready}
                                  onClick={() =>
                                    void handleCopyPersonalizedMessage(
                                      guest.id,
                                      personalizedMessage,
                                    )
                                  }
                                  title={
                                    readiness.reason || 'Copier le message WhatsApp personnalisé'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                                >
                                  {copiedMsgId === guest.id ? (
                                    <Check className="h-3 w-3 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedMsgId === guest.id ? 'Msg copié' : 'Copier msg'}</span>
                                </button>

                                <WhatsAppShareButton
                                  href={whatsappHref}
                                  disabled={!readiness.ready}
                                  disabledReason={readiness.reason ?? undefined}
                                  title="Envoyer sur WhatsApp"
                                />

                                <button
                                  type="button"
                                  onClick={() => void handleCopyLink(guest.id, inv.publicToken)}
                                  title="Copier uniquement le lien"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1.5 text-[11px] font-medium hover:border-[#6B35C4] cursor-pointer"
                                >
                                  {copiedId === guest.id ? (
                                    <Check className="h-3 w-3 text-[#16A34A]" />
                                  ) : (
                                    <Copy className="h-3 w-3" />
                                  )}
                                  <span>{copiedId === guest.id ? 'Copié' : 'Lien'}</span>
                                </button>

                                <a
                                  href={`/i/${inv.publicToken}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#E6E3EE] px-2.5 py-1.5 text-[11px] font-medium text-[#6B35C4] hover:border-[#6B35C4]"
                                >
                                  <ExternalLink className="h-3 w-3" />
                                  <span>Voir</span>
                                </a>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {previewMessageModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
              onClick={() => setPreviewMessageModal(null)}
            >
              <div
                className="w-full max-w-lg rounded-2xl border border-[#E6E3EE] bg-white p-5 shadow-2xl space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#111115]">
                      Message WhatsApp personnalisé — {previewMessageModal.guestName}
                    </h3>
                    <p className="text-[11px] text-[#5A5766]">
                      {previewMessageModal.phone
                        ? `Destinataire : ${previewMessageModal.phone}`
                        : 'Aucun numéro enregistré : WhatsApp ouvrira la sélection de contact.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewMessageModal(null)}
                    className="rounded-lg p-1.5 text-[#5A5766] hover:bg-[#F8F7FA] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-xl border border-[#D4E6DA] bg-[#ECE5DD] p-4">
                  <div className="rounded-xl bg-[#D9FDD3] px-4 py-3 text-xs text-[#111B21] whitespace-pre-wrap leading-relaxed shadow-sm">
                    {previewMessageModal.message}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(previewMessageModal.message);
                      setSuccess(`Message de « ${previewMessageModal.guestName} » copié.`);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2 text-xs font-medium hover:border-[#6B35C4] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copier le message</span>
                  </button>
                  <WhatsAppShareButton
                    href={previewMessageModal.whatsappHref}
                    disabled={!previewMessageModal.message}
                    size="lg"
                    title="Envoyer sur WhatsApp"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
