import React, { useEffect, useState } from 'react';
import { RefreshCw, Settings, ShieldCheck } from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useAuth } from '../hooks/useAuth';
import { formatDateTimeFr } from '../lib/utils';
import { listAllAuditLogs } from '../services/studioService';
import { ROLE_LABELS, type AuditLogItem, type UserRole } from '../types/domain';

export const SettingsPage: React.FC = () => {
  const { profile, serverSession } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listAllAuditLogs(50);
      setLogs(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger le journal d’audit.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#E6E3EE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#6B35C4]">
            <Settings className="h-4 w-4" />
            <span>Configuration & Audit</span>
          </div>
          <h2 className="mt-1 text-xl font-semibold text-[#111115]">
            Paramètres de l’agence et sécurité
          </h2>
          <p className="mt-1 text-xs text-[#5A5766]">
            Consultez votre session vérifiée, les paramètres d’application mobile PWA et le journal d’audit.
          </p>
        </div>

        <PWAInstallButton />
      </section>

      {error && <FeedbackBanner variant="error" message={error} onDismiss={() => setError(null)} />}

      <section className="rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#6B35C4]" />
          <h3 className="text-sm font-semibold text-[#111115]">Session active vérifiée</h3>
        </div>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs pt-2">
          <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
            <dt className="text-[#5A5766]">Compte</dt>
            <dd className="mt-1 font-semibold text-[#111115] truncate">{profile?.displayName}</dd>
          </div>
          <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
            <dt className="text-[#5A5766]">Adresse e-mail</dt>
            <dd className="mt-1 font-mono text-[#111115] truncate">{profile?.email}</dd>
          </div>
          <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
            <dt className="text-[#5A5766]">Rôle agence</dt>
            <dd className="mt-1 font-semibold text-[#6B35C4]">
              {profile ? ROLE_LABELS[profile.role as UserRole] : '—'}
            </dd>
          </div>
          <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3">
            <dt className="text-[#5A5766]">Session Supabase</dt>
            <dd className="mt-1 font-medium text-[#16A34A]">
              {serverSession?.emailVerified ? 'Vérifié côté serveur' : 'Non vérifié'}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
        <div className="border-b border-[#E6E3EE] px-5 py-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#111115]">
            Journal complet d’audit (<span className="tabular-nums">{logs.length}</span>)
          </h3>
          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B35C4] hover:underline cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
              <tr>
                <th className="px-5 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Acteur</th>
                <th className="px-4 py-3 font-medium">Collection</th>
                <th className="px-4 py-3 font-medium">Détails</th>
                <th className="px-5 py-3 text-right font-medium">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E3EE]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-[#5A5766]">
                    Aucune entrée dans le journal d’audit.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id}>
                    <td className="px-5 py-3 font-mono font-medium text-[#111115] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-[#5A5766]">{log.actorEmail}</td>
                    <td className="px-4 py-3 font-mono text-[#6B35C4]">{log.targetCollection}</td>
                    <td className="px-4 py-3 text-[#5A5766] max-w-[260px] truncate">
                      {log.details || log.targetId}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-[#5A5766] whitespace-nowrap">
                      {formatDateTimeFr(log.createdAt)}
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
