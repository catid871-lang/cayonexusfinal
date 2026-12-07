import React, { useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { useAuth } from '../hooks/useAuth';
import { formatDateTimeFr } from '../lib/utils';
import {
  assignStaffToEvent,
  inviteStaffMember,
  listEventStaffAssignments,
  listEvents,
  listStaffInvitations,
  listStaffUsers,
  revokeStaffFromEvent,
  updateStaffInvitationStatus,
  updateStaffUserAccount,
} from '../services/studioService';
import {
  EVENT_STATUS_LABELS,
  ROLE_LABELS,
  UserRole,
  type CayoEventRecord,
  type EventStaffRecord,
  type StaffInvitationRecord,
  type StaffRole,
  type StaffUserProfile,
} from '../types/domain';

export const TeamPage: React.FC = () => {
  const { profile } = useAuth();
  const [users, setUsers] = useState<StaffUserProfile[]>([]);
  const [invitations, setInvitations] = useState<StaffInvitationRecord[]>([]);
  const [events, setEvents] = useState<CayoEventRecord[]>([]);
  const [assignments, setAssignments] = useState<EventStaffRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Formulaire de pré-autorisation
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<StaffRole>(UserRole.EVENT_MANAGER);
  const [submittingInvite, setSubmittingInvite] = useState(false);

  // Formulaire d'affectation à un événement
  const [assignEventId, setAssignEventId] = useState('');
  const [assignUserUid, setAssignUserUid] = useState('');
  const [assignRole, setAssignRole] = useState<UserRole.EVENT_MANAGER | UserRole.GATEKEEPER>(
    UserRole.EVENT_MANAGER,
  );
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uList, invList, evtList, assignList] = await Promise.all([
        listStaffUsers(),
        listStaffInvitations(),
        listEvents(),
        listEventStaffAssignments(),
      ]);
      setUsers(uList);
      setInvitations(invList);
      setEvents(evtList);
      setAssignments(assignList);
      if (evtList.length > 0 && !assignEventId) {
        setAssignEventId(evtList[0].id);
      }
      const assignableUsers = uList.filter(
        (u) => u.status === 'active' && u.role !== UserRole.SUPER_ADMIN,
      );
      if (assignableUsers.length > 0 && !assignUserUid) {
        setAssignUserUid(assignableUsers[0].uid);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger l’équipe.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!email.trim() || !email.includes('@') || displayName.trim().length < 2) {
      setError('Veuillez saisir un nom complet et une adresse e-mail valide.');
      return;
    }

    setSubmittingInvite(true);
    try {
      await inviteStaffMember({ email, displayName, role });
      setSuccess(
        `Invitation préparée pour ${email.trim().toLowerCase()} (${ROLE_LABELS[role]}).`,
      );
      setEmail('');
      setDisplayName('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de création de l’invitation.');
    } finally {
      setSubmittingInvite(false);
    }
  };

  const handleToggleUserStatus = async (member: StaffUserProfile) => {
    if (member.uid === profile?.uid) {
      setError('Vous ne pouvez pas désactiver votre propre compte Super Administrateur.');
      return;
    }
    setError(null);
    setSuccess(null);
    const nextStatus = member.status === 'active' ? 'disabled' : 'active';
    try {
      await updateStaffUserAccount(member.uid, { status: nextStatus });
      setSuccess(
        nextStatus === 'disabled'
          ? `Compte de ${member.displayName} désactivé immédiatement.`
          : `Compte de ${member.displayName} réactivé.`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour du statut.');
    }
  };

  const handleChangeRole = async (member: StaffUserProfile, nextRole: StaffRole) => {
    if (member.uid === profile?.uid) {
      setError('Vous ne pouvez pas rétrograder votre propre compte.');
      return;
    }
    setError(null);
    setSuccess(null);
    try {
      await updateStaffUserAccount(member.uid, { role: nextRole });
      setSuccess(`Rôle de ${member.displayName} mis à jour : ${ROLE_LABELS[nextRole]}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la mise à jour du rôle.');
    }
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignEventId || !assignUserUid) {
      setError('Sélectionnez un événement et un membre du personnel actif.');
      return;
    }
    setError(null);
    setSuccess(null);
    setSubmittingAssign(true);
    try {
      await assignStaffToEvent({
        eventId: assignEventId,
        userUid: assignUserUid,
        assignedRole: assignRole,
      });
      setSuccess('Affectation à l’événement enregistrée et synchronisée.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Échec de l’affectation.');
    } finally {
      setSubmittingAssign(false);
    }
  };

  const handleRevokeAssignment = async (assign: EventStaffRecord) => {
    setError(null);
    setSuccess(null);
    try {
      await revokeStaffFromEvent(assign.eventId, assign.userUid);
      setSuccess('Affectation révoquée.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la révocation.');
    }
  };

  const userById = new Map(users.map((u) => [u.uid, u]));
  const eventById = new Map(events.map((e) => [e.id, e]));

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E6E3EE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#6B35C4] font-medium">
            <ShieldCheck className="h-4 w-4" />
            <span>Administration Agence · Réservé Super Admin</span>
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[#111115]">
            Équipe et autorisations Cayo Nexus
          </h2>
          <p className="mt-1 text-xs text-[#5A5766] max-w-2xl leading-relaxed">
            Consultez et administrez les comptes du personnel actifs dans Supabase Auth et
            affectez nominativement l’équipe aux réceptions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E6E3EE] bg-white px-3.5 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </section>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && (
        <FeedbackBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ajout / invitation collaborateur (provisoire) */}
        <section className="lg:col-span-5 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <MailPlus className="h-4 w-4 text-[#6B35C4]" />
            <h3 className="text-sm font-semibold text-[#111115]">
              Inviter un membre du personnel
            </h3>
          </div>
          <p className="text-xs text-[#5A5766] leading-relaxed">
            Aucune inscription libre n’est possible. L’ajout de nouveaux collaborateurs est
            temporairement indisponible et nécessite le système sécurisé d’invitation Supabase à
            venir (Edge Function dédiée).
          </p>

          <form onSubmit={(e) => void handleInviteSubmit(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Nom complet
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ex. Sarah Kabongo"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Adresse e-mail professionnelle
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="sarah.kabongo@cayonexus.com"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Rôle attribué
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              >
                <option value={UserRole.EVENT_MANAGER}>Gestionnaire d’événements</option>
                <option value={UserRole.GATEKEEPER}>Portier / Smart Scan</option>
                <option value={UserRole.SUPER_ADMIN}>Super Administrateur</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={submittingInvite}
              className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>
                {submittingInvite
                  ? 'Enregistrement...'
                  : 'Invitation sécurisée Supabase à venir'}
              </span>
            </button>
          </form>
        </section>

        {/* Affecter un personnel à un événement */}
        <section className="lg:col-span-7 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[#6B35C4]" />
            <h3 className="text-sm font-semibold text-[#111115]">
              Affecter aux événements (event_staff)
            </h3>
          </div>

          {events.length === 0 ||
          users.filter((u) => u.status === 'active' && u.role !== UserRole.SUPER_ADMIN).length ===
            0 ? (
            <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-4 text-xs text-[#5A5766]">
              Créez au moins un événement et activez au moins un compte Gestionnaire ou Portier
              pour gérer les affectations ciblées par événement.
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleAssignSubmit(e)}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
            >
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Événement
                </label>
                <select
                  value={assignEventId}
                  onChange={(e) => setAssignEventId(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title} ({EVENT_STATUS_LABELS[ev.status]})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Collaborateur
                </label>
                <select
                  value={assignUserUid}
                  onChange={(e) => setAssignUserUid(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                >
                  {users
                    .filter((u) => u.status === 'active' && u.role !== UserRole.SUPER_ADMIN)
                    .map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">
                  Rôle sur place
                </label>
                <select
                  value={assignRole}
                  onChange={(e) =>
                    setAssignRole(e.target.value as UserRole.EVENT_MANAGER | UserRole.GATEKEEPER)
                  }
                  className="w-full min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs"
                >
                  <option value={UserRole.EVENT_MANAGER}>Gestionnaire</option>
                  <option value={UserRole.GATEKEEPER}>Portier</option>
                </select>
              </div>

              <div className="sm:col-span-4 flex justify-end">
                <button
                  type="submit"
                  disabled={submittingAssign}
                  className="min-h-[40px] rounded-lg bg-[#111115] px-4 py-2 text-xs font-medium text-white hover:bg-[#26262F] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {submittingAssign ? 'Affectation...' : 'Affecter à l’événement'}
                </button>
              </div>
            </form>
          )}

          {/* Liste des affectations */}
          {assignments.length > 0 && (
            <div className="border-t border-[#E6E3EE] pt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[#5A5766] border-b border-[#E6E3EE]">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Événement</th>
                    <th className="py-2 pr-3 font-medium">Personnel</th>
                    <th className="py-2 pr-3 font-medium">Rôle</th>
                    <th className="py-2 pr-3 font-medium">Statut</th>
                    <th className="py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E3EE]">
                  {assignments.map((a) => {
                    const m = userById.get(a.userUid);
                    const ev = eventById.get(a.eventId);
                    return (
                      <tr key={a.id}>
                        <td className="py-2.5 pr-3 font-medium text-[#111115]">
                          {ev?.title ?? a.eventId}
                        </td>
                        <td className="py-2.5 pr-3 text-[#5A5766]">
                          {m?.displayName ?? a.userUid}
                        </td>
                        <td className="py-2.5 pr-3 text-[#5A5766]">
                          {ROLE_LABELS[a.assignedRole]}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={
                              a.status === 'active'
                                ? 'text-[#16A34A] font-medium'
                                : 'text-[#DC2626] font-medium'
                            }
                          >
                            {a.status === 'active' ? 'Actif' : 'Révoqué'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          {a.status === 'active' && (
                            <button
                              type="button"
                              onClick={() => void handleRevokeAssignment(a)}
                              className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                            >
                              Révoquer
                            </button>
                          )}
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

      {/* Comptes du personnel actifs */}
      <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
        <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111115]">
            Comptes du personnel enregistrés ({users.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
              <tr>
                <th className="px-5 py-3 font-medium">Collaborateur</th>
                <th className="px-4 py-3 font-medium">E-mail</th>
                <th className="px-4 py-3 font-medium">Rôle</th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3EE]">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#5A5766]">
                    Aucun collaborateur enregistré.
                  </td>
                </tr>
              ) : (
                users.map((member) => {
                  const isSelf = member.uid === profile?.uid;
                  return (
                    <tr key={member.uid}>
                      <td className="px-5 py-3 font-medium text-[#111115]">{member.displayName}</td>
                      <td className="px-4 py-3 text-[#5A5766]">{member.email}</td>
                      <td className="px-4 py-3">
                        {isSelf ? (
                          <span className="font-medium text-[#6B35C4]">
                            {ROLE_LABELS[member.role]}
                          </span>
                        ) : (
                          <select
                            value={member.role}
                            onChange={(e) =>
                              void handleChangeRole(member, e.target.value as StaffRole)
                            }
                            aria-label={`Rôle de ${member.displayName}`}
                            className="rounded border border-[#E6E3EE] bg-white px-2 py-1 text-xs"
                          >
                            <option value={UserRole.EVENT_MANAGER}>Gestionnaire</option>
                            <option value={UserRole.GATEKEEPER}>Portier</option>
                            <option value={UserRole.SUPER_ADMIN}>Super Admin</option>
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 font-medium ${
                            member.status === 'active' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                          }`}
                        >
                          {member.status === 'active' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <Ban className="h-3.5 w-3.5" />
                          )}
                          <span>{member.status === 'active' ? 'Actif' : 'Désactivé'}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => void handleToggleUserStatus(member)}
                            className="text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
                          >
                            {member.status === 'active' ? 'Désactiver' : 'Réactiver'}
                          </button>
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

      {/* Invitations pré-autorisées */}
      <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
        <div className="border-b border-[#E6E3EE] px-5 py-4">
          <h3 className="text-sm font-semibold text-[#111115]">
            Pré-autorisations envoyées ({invitations.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
              <tr>
                <th className="px-5 py-3 font-medium">Nom</th>
                <th className="px-4 py-3 font-medium">E-mail</th>
                <th className="px-4 py-3 font-medium">Rôle</th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-4 py-3 font-medium">Créée le</th>
                <th className="px-5 py-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3EE]">
              {invitations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#5A5766]">
                    Aucune pré-autorisation créée pour le moment.
                  </td>
                </tr>
              ) : (
                invitations.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 font-medium text-[#111115]">{inv.displayName}</td>
                    <td className="px-4 py-3 text-[#5A5766]">{inv.email}</td>
                    <td className="px-4 py-3 text-[#5A5766]">{ROLE_LABELS[inv.role]}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${
                          inv.status === 'accepted'
                            ? 'text-[#16A34A]'
                            : inv.status === 'pending'
                              ? 'text-[#D97706]'
                              : 'text-[#DC2626]'
                        }`}
                      >
                        {inv.status === 'accepted'
                          ? 'Activée'
                          : inv.status === 'pending'
                            ? 'En attente d’activation'
                            : 'Révoquée'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#5A5766] tabular-nums">
                      {formatDateTimeFr(inv.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateStaffInvitationStatus(inv.id, 'revoked').then(loadAll)
                          }
                          className="text-xs font-medium text-[#DC2626] hover:underline cursor-pointer"
                        >
                          Révoquer
                        </button>
                      )}
                      {inv.status === 'revoked' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateStaffInvitationStatus(inv.id, 'pending').then(loadAll)
                          }
                          className="text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
                        >
                          Réactiver
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
