import React, { useEffect, useState } from 'react';
import { Building2, Edit3, Plus, Search, X } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { formatDateFr } from '../lib/utils';
import {
  createOrganization,
  listOrganizations,
  updateOrganization,
} from '../services/studioService';
import {
  CLIENT_TYPE_LABELS,
  type ClientType,
  type OrganizationRecord,
  type OrganizationStatus,
} from '../types/domain';

export const ClientsPage: React.FC = () => {
  const [clients, setClients] = useState<OrganizationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [clientType, setClientType] = useState<ClientType>('COUPLE');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<OrganizationStatus>('active');
  const [saving, setSaving] = useState(false);

  const loadClients = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listOrganizations();
      setClients(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger les clients.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadClients();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setClientType('COUPLE');
    setContactName('');
    setContactPhone('');
    setContactEmail('');
    setNotes('');
    setStatus('active');
    setShowForm(false);
  };

  const startEdit = (org: OrganizationRecord) => {
    setEditingId(org.id);
    setName(org.name);
    setClientType(org.clientType);
    setContactName(org.contactName);
    setContactPhone(org.contactPhone ?? '');
    setContactEmail(org.contactEmail ?? '');
    setNotes(org.notes ?? '');
    setStatus(org.status);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (name.trim().length < 2 || contactName.trim().length < 2) {
      setError('Veuillez saisir le nom du client et le nom du contact principal.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateOrganization(editingId, {
          name,
          clientType,
          contactName,
          contactPhone,
          contactEmail,
          notes,
          status,
        });
        setSuccess(`Fiche client « ${name.trim()} » mise à jour.`);
      } else {
        await createOrganization({
          name,
          clientType,
          contactName,
          contactPhone,
          contactEmail,
          notes,
        });
        setSuccess(`Client « ${name.trim()} » enregistré avec succès.`);
      }
      resetForm();
      await loadClients();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = clients.filter((c) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.contactName.toLowerCase().includes(q) ||
      (c.contactPhone ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E6E3EE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B35C4]">
            <Building2 className="h-4 w-4" />
            <span>Répertoire Agence</span>
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[#111115]">Clients de l’agence</h2>
          <p className="mt-1 text-xs text-[#5A5766]">
            Couples, entreprises et institutions pour lesquels Cayo Nexus conçoit et gère les événements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showForm) {
              resetForm();
            } else {
              setShowForm(true);
            }
          }}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {showForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
          <span>{showForm ? 'Fermer le formulaire' : 'Nouveau client'}</span>
        </button>
      </section>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && (
        <FeedbackBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />
      )}

      {showForm && (
        <section className="rounded-xl border border-[#E6E3EE] bg-white p-6">
          <h3 className="text-sm font-semibold text-[#111115] mb-4">
            {editingId ? 'Modifier la fiche client' : 'Enregistrer un nouveau client'}
          </h3>
          <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Nom du client / Famille / Entreprise *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Famille Kalonji & Makiese"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Catégorie de client *
              </label>
              <select
                value={clientType}
                onChange={(e) => setClientType(e.target.value as ClientType)}
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              >
                <option value="COUPLE">Couple / Mariés</option>
                <option value="CORPORATE">Entreprise</option>
                <option value="INSTITUTION">Institution</option>
                <option value="PRIVATE">Particulier</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Contact principal *
              </label>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="ex. Arnold Kalonji"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Téléphone / WhatsApp
              </label>
              <input
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+243 81 000 0000"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#111115] mb-1">
                E-mail de contact
              </label>
              <input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="contact@exemple.com"
                className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            {editingId && (
              <div>
                <label className="block text-xs font-medium text-[#111115] mb-1">Statut</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrganizationStatus)}
                  className="w-full min-h-[42px] rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-sm"
                >
                  <option value="active">Actif</option>
                  <option value="archived">Archivé</option>
                </select>
              </div>
            )}

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#111115] mb-1">
                Notes internes agence
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Préférences, protocole, remarques commerciales..."
                className="w-full rounded-lg border border-[#E6E3EE] px-3 py-2 text-sm focus:outline-none focus:border-[#6B35C4]"
              />
            </div>

            <div className="md:col-span-2 flex justify-end gap-3">
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[40px] rounded-lg border border-[#E6E3EE] bg-white px-4 py-2 text-xs font-medium text-[#111115] hover:bg-[#F8F7FA] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] rounded-lg bg-[#6B35C4] px-5 py-2 text-xs font-medium text-white hover:bg-[#5828A8] cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Enregistrement...' : editingId ? 'Mettre à jour' : 'Créer le client'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Liste des clients */}
      <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6E3EE] px-5 py-4">
          <span className="text-sm font-semibold text-[#111115] tabular-nums">
            {filtered.length} client{filtered.length > 1 ? 's' : ''}
          </span>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[#8E899B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher un client..."
              className="w-full rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] pl-8 pr-3 py-2 text-xs focus:bg-white focus:outline-none focus:border-[#6B35C4]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
              <tr>
                <th className="px-5 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Contact</th>
                <th className="px-4 py-3 font-medium">Téléphone</th>
                <th className="px-4 py-3 font-medium">Statut</th>
                <th className="px-4 py-3 font-medium">Créé le</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3EE]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#5A5766]">
                    Chargement des clients...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#5A5766]">
                    Aucun client enregistré pour le moment. Cliquez sur « Nouveau client » pour commencer.
                  </td>
                </tr>
              ) : (
                filtered.map((org) => (
                  <tr key={org.id} className="hover:bg-[#F8F7FA]/80">
                    <td className="px-5 py-3 font-semibold text-[#111115]">{org.name}</td>
                    <td className="px-4 py-3 text-[#5A5766]">
                      {CLIENT_TYPE_LABELS[org.clientType]}
                    </td>
                    <td className="px-4 py-3 text-[#111115]">{org.contactName}</td>
                    <td className="px-4 py-3 font-mono text-[#5A5766]">
                      {org.contactPhone || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium ${
                          org.status === 'active' ? 'text-[#16A34A]' : 'text-[#757184]'
                        }`}
                      >
                        {org.status === 'active' ? 'Actif' : 'Archivé'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#5A5766] tabular-nums">
                      {formatDateFr(org.createdAt)}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => startEdit(org)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Modifier</span>
                      </button>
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
