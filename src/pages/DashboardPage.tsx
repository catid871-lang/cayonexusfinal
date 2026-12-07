import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Database,
  Mail,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  UserCheck,
  Users,
  Wine,
} from 'lucide-react';
import { FeedbackBanner } from '../components/FeedbackBanner';
import { StatCard } from '../components/StatCard';
import { useAuth } from '../hooks/useAuth';
import { useSupabaseRealtimeSync } from '../hooks/useSupabaseRealtimeSync';
import { formatDateFr } from '../lib/utils';
import {
  fetchArchitectureBlueprint,
  fetchDashboardMetrics,
  fetchRecentAuditLogs,
  fetchServerHealth,
} from '../services/dashboardService';
import {
  EVENT_STATUS_LABELS,
  ROLE_LABELS,
  UserRole,
  type AuditLogItem,
  type BlueprintCollectionSpec,
  type DashboardMetrics,
  type SystemHealthResponse,
} from '../types/domain';

interface QuickAccessItem {
  to: string;
  label: string;
  description: string;
  status: string;
  icon: React.ReactNode;
  allowedRoles: UserRole[];
}

const QUICK_ACCESS_MODULES: QuickAccessItem[] = [
  {
    to: '/evenements',
    label: 'Événements',
    description: 'Pilotage des mariages, galas et réceptions clients.',
    status: 'Opérationnel',
    icon: <CalendarDays className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/clients',
    label: 'Clients',
    description: 'Répertoire des organisations et contacts de l’agence.',
    status: 'Opérationnel',
    icon: <Building2 className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/invitations',
    label: 'Invitations',
    description: 'Studio visuel des 8 sections, aperçu temps réel et liens QR.',
    status: 'Opérationnel',
    icon: <Mail className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/invites',
    label: 'Invités',
    description: 'Suivi RSVP, accompagnateurs et confirmations.',
    status: 'Opérationnel',
    icon: <Users className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/tables',
    label: 'Plan de table',
    description: 'Répartition des invités et capacités par table.',
    status: 'Opérationnel',
    icon: <Table2 className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/programme',
    label: 'Programme',
    description: 'Déroulé horaire et étapes des cérémonies.',
    status: 'Opérationnel',
    icon: <CalendarClock className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/boissons',
    label: 'Boissons',
    description: 'Catalogue boissons alcoolisées et sans alcool.',
    status: 'Opérationnel',
    icon: <Wine className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/livre-dor',
    label: "Livre d'or",
    description: 'Messages des invités et modération.',
    status: 'Opérationnel',
    icon: <BookOpen className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
  },
  {
    to: '/smart-scan',
    label: 'Smart Scan',
    description: 'Contrôle d’accès portiers anti-réutilisation.',
    status: 'Opérationnel',
    icon: <QrCode className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN, UserRole.GATEKEEPER],
  },
  {
    to: '/equipe',
    label: 'Équipe',
    description: 'Gestion du personnel et des autorisations internes.',
    status: 'Opérationnel',
    icon: <ShieldCheck className="h-4 w-4" />,
    allowedRoles: [UserRole.SUPER_ADMIN],
  },
];

const INITIAL_METRICS: DashboardMetrics = {
  eventsCount: 0,
  publishedEventsCount: 0,
  draftEventsCount: 0,
  archivedEventsCount: 0,
  invitationsMetricsAvailable: false,
  invitationsCount: null,
  guestsCount: null,
  validatedEntriesCount: null,
  confirmedCount: null,
  declinedCount: null,
  pendingCount: null,
  totalAuthorizedPlaces: null,
  confirmedPlacesCount: null,
  confirmationRate: null,
  participationRate: null,
  recentEvents: [],
  hasAnyData: false,
};

export const DashboardPage: React.FC = () => {
  const { profile, serverSession } = useAuth();
  const isSuperAdmin = profile?.role === UserRole.SUPER_ADMIN;

  const [metrics, setMetrics] = useState<DashboardMetrics>(INITIAL_METRICS);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [collections, setCollections] = useState<BlueprintCollectionSpec[]>([]);
  const [health, setHealth] = useState<SystemHealthResponse | null>(null);
  const [collectionFilter, setCollectionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshSuccess, setRefreshSuccess] = useState<string | null>(null);

  const loadDashboard = async (showConfirmation = false) => {
    setLoading(true);
    setError(null);
    if (!showConfirmation) {
      setRefreshSuccess(null);
    }
    try {
      const [metricsData, logsData, healthData, blueprintData] = await Promise.all([
        fetchDashboardMetrics(),
        fetchRecentAuditLogs(8),
        fetchServerHealth(),
        isSuperAdmin
          ? fetchArchitectureBlueprint()
          : Promise.resolve({ collectionsCount: 0, collections: [] as BlueprintCollectionSpec[] }),
      ]);
      setMetrics(metricsData);
      setAuditLogs(logsData);
      setHealth(healthData);
      setCollections(blueprintData.collections);
      if (showConfirmation) {
        setRefreshSuccess('Indicateurs événements et journaux d’audit actualisés depuis Supabase.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les données du tableau de bord.',
      );
    } finally {
      setLoading(false);
    }
  };

  const refreshDashboardSilently = async () => {
    try {
      const [metricsData, logsData] = await Promise.all([
        fetchDashboardMetrics(),
        fetchRecentAuditLogs(8),
      ]);
      setMetrics(metricsData);
      setAuditLogs(logsData);
    } catch {
      // Actualisation temps réel silencieuse
    }
  };

  useEffect(() => {
    void loadDashboard(false);
  }, [isSuperAdmin]);

  useSupabaseRealtimeSync({
    channelKey: 'dashboard',
    enabled: Boolean(profile),
    tables: [
      { table: 'events' },
      { table: 'invitations' },
      { table: 'guests' },
      { table: 'scan_logs' },
      { table: 'audit_logs' },
    ],
    onSync: () => refreshDashboardSilently(),
  });

  const visibleQuickModules = QUICK_ACCESS_MODULES.filter((mod) =>
    profile ? mod.allowedRoles.includes(profile.role as UserRole) : false,
  );

  const filteredCollections = collections.filter((col) => {
    const q = collectionFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      col.path.toLowerCase().includes(q) ||
      col.entityName.toLowerCase().includes(q) ||
      col.description.toLowerCase().includes(q)
    );
  });

  const formattedToday = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const totalInvForBars =
    metrics.invitationsMetricsAvailable && metrics.invitationsCount !== null
      ? Math.max(1, metrics.invitationsCount)
      : 1;
  const confirmedPct =
    metrics.invitationsMetricsAvailable && metrics.confirmedCount !== null
      ? Math.round((metrics.confirmedCount / totalInvForBars) * 100)
      : 0;
  const pendingPct =
    metrics.invitationsMetricsAvailable && metrics.pendingCount !== null
      ? Math.round((metrics.pendingCount / totalInvForBars) * 100)
      : 0;
  const declinedPct =
    metrics.invitationsMetricsAvailable && metrics.declinedCount !== null
      ? Math.round((metrics.declinedCount / totalInvForBars) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Bannière de bienvenue */}
      <section className="rounded-2xl border border-[#E6E3EE] bg-white p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5766]">
            <span className="font-medium text-[#6B35C4]">
              {profile ? ROLE_LABELS[profile.role as UserRole] : 'Studio Cayo Nexus'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{formattedToday}</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#111115] text-balance">
            Bienvenue, {profile?.displayName ?? 'Gestionnaire'}
          </h2>
          <p className="text-sm text-[#5A5766] leading-relaxed">
            Pilotez les événements de l’agence Cayo Nexus, suivez les confirmations de présence et
            concevez vos cartons d’invitation numériques.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadDashboard(true)}
          disabled={loading}
          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors whitespace-nowrap shrink-0 self-start md:self-auto cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4] focus-visible:ring-offset-2"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Chargement...' : 'Actualiser les données'}</span>
        </button>
      </section>

      {error && (
        <FeedbackBanner
          variant="error"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {refreshSuccess && (
        <FeedbackBanner
          variant="success"
          message={refreshSuccess}
          onDismiss={() => setRefreshSuccess(null)}
        />
      )}

      {/* 4 indicateurs clés */}
      <section aria-label="Indicateurs principaux" className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard
            label="Nombre d'événements"
            value={metrics.eventsCount}
            loading={loading}
            icon={<CalendarDays className="h-5 w-5" />}
            helperText={
              metrics.eventsCount === 0
                ? 'Aucun événement enregistré pour le moment.'
                : `${metrics.publishedEventsCount} publié(s) · ${metrics.draftEventsCount} brouillon(s) · ${metrics.archivedEventsCount} archivé(s)`
            }
          />
          <StatCard
            label="Nombre d'invitations"
            value={
              metrics.invitationsMetricsAvailable && metrics.invitationsCount !== null
                ? metrics.invitationsCount
                : 0
            }
            loading={loading}
            icon={<Mail className="h-5 w-5" />}
            helperText={
              !metrics.invitationsMetricsAvailable || metrics.invitationsCount === null
                ? 'Aucune invitation chargée.'
                : metrics.invitationsCount === 0
                  ? 'Aucune invitation générée pour le moment.'
                  : `${metrics.totalAuthorizedPlaces ?? 0} place(s) autorisée(s) au total.`
            }
          />
          <StatCard
            label="Nombre d'invités"
            value={
              metrics.invitationsMetricsAvailable && metrics.guestsCount !== null
                ? metrics.guestsCount
                : 0
            }
            loading={loading}
            icon={<Users className="h-5 w-5" />}
            helperText={
              !metrics.invitationsMetricsAvailable || metrics.guestsCount === null
                ? 'Aucun invité chargé.'
                : metrics.guestsCount === 0
                  ? 'Aucun invité enregistré pour le moment.'
                  : `${metrics.validatedEntriesCount ?? 0} entrée(s) validée(s) sur place.`
            }
          />
          <StatCard
            label="Confirmations de présence"
            value={
              metrics.invitationsMetricsAvailable && metrics.confirmedCount !== null
                ? metrics.confirmedCount
                : 0
            }
            loading={loading}
            icon={<UserCheck className="h-5 w-5" />}
            helperText={
              !metrics.invitationsMetricsAvailable || metrics.confirmedCount === null
                ? 'En attente de réponses RSVP.'
                : metrics.invitationsCount === 0
                  ? 'En attente de réponses RSVP.'
                  : `${metrics.confirmedPlacesCount ?? 0} place(s) confirmée(s) · ${metrics.confirmationRate ?? 0}% de confirmation.`
            }
          />
        </div>

        {!loading && !metrics.hasAnyData && (
          <FeedbackBanner
            variant="info"
            message="Aucun événement enregistré dans Supabase pour votre périmètre. Créez votre premier client puis un événement pour démarrer."
          />
        )}
      </section>

      {/* Statistiques de participation + Événements récents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-5">
          <div className="flex items-center justify-between gap-4 border-b border-[#E6E3EE] pb-3.5">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Statistiques de participation
              </h3>
            </div>
            <span className="text-xs font-medium text-[#6B35C4] tabular-nums">
              {metrics.invitationsMetricsAvailable && metrics.invitationsCount !== null
                ? `${metrics.invitationsCount} carton${metrics.invitationsCount > 1 ? 's' : ''}`
                : '0 carton'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5">
              <p className="text-xs text-[#5A5766]">Taux de confirmation RSVP</p>
              <p className="mt-1 text-2xl font-semibold text-[#111115] tabular-nums">
                {metrics.invitationsMetricsAvailable && metrics.confirmationRate !== null
                  ? `${metrics.confirmationRate}%`
                  : '0%'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5A5766] tabular-nums">
                {`${metrics.confirmedPlacesCount ?? 0} / ${metrics.totalAuthorizedPlaces ?? 0} places`}
              </p>
            </div>
            <div className="rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] p-3.5">
              <p className="text-xs text-[#5A5766]">Participation réelle (accueil)</p>
              <p className="mt-1 text-2xl font-semibold text-[#111115] tabular-nums">
                {metrics.invitationsMetricsAvailable && metrics.participationRate !== null
                  ? `${metrics.participationRate}%`
                  : '0%'}
              </p>
              <p className="mt-0.5 text-[11px] text-[#5A5766] tabular-nums">
                {`${metrics.validatedEntriesCount ?? 0} entrée(s) scannée(s)`}
              </p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="space-y-1">
              <div className="flex justify-between text-[#111115] font-medium tabular-nums">
                <span>Confirmées</span>
                <span>
                  {metrics.invitationsMetricsAvailable && metrics.confirmedCount !== null
                    ? `${metrics.confirmedCount} (${(metrics.invitationsCount ?? 0) > 0 ? confirmedPct : 0}%)`
                    : 'Indisponible'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#F1EFF6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all"
                  style={{
                    width: `${metrics.invitationsMetricsAvailable && (metrics.invitationsCount ?? 0) > 0 ? confirmedPct : 0}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[#111115] font-medium tabular-nums">
                <span>En attente</span>
                <span>
                  {metrics.invitationsMetricsAvailable && metrics.pendingCount !== null
                    ? `${metrics.pendingCount} (${(metrics.invitationsCount ?? 0) > 0 ? pendingPct : 0}%)`
                    : 'Indisponible'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#F1EFF6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#6B35C4] transition-all"
                  style={{
                    width: `${metrics.invitationsMetricsAvailable && (metrics.invitationsCount ?? 0) > 0 ? pendingPct : 0}%`,
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[#111115] font-medium tabular-nums">
                <span>Déclinées</span>
                <span>
                  {metrics.invitationsMetricsAvailable && metrics.declinedCount !== null
                    ? `${metrics.declinedCount} (${(metrics.invitationsCount ?? 0) > 0 ? declinedPct : 0}%)`
                    : 'Indisponible'}
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#F1EFF6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#DC2626] transition-all"
                  style={{
                    width: `${metrics.invitationsMetricsAvailable && (metrics.invitationsCount ?? 0) > 0 ? declinedPct : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
          <div className="flex items-center justify-between gap-4 border-b border-[#E6E3EE] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <CalendarDays className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Événements récents
              </h3>
            </div>
            <Link
              to="/evenements"
              className="text-xs font-medium text-[#6B35C4] hover:underline"
            >
              Tous les événements
            </Link>
          </div>

          {loading ? (
            <div className="p-5 space-y-2.5">
              <div className="h-12 rounded-lg bg-[#F8F7FA]" />
              <div className="h-12 rounded-lg bg-[#F8F7FA]" />
            </div>
          ) : metrics.recentEvents.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-[#111115]">Aucun événement</p>
              <p className="mt-1 text-xs text-[#5A5766]">
                Créez un client puis un événement pour démarrer la production des invitations.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E6E3EE]">
              {metrics.recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#F8F7FA]/70 transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#111115] truncate">{ev.title}</p>
                    <p className="text-xs text-[#5A5766] truncate">
                      {formatDateFr(ev.eventDate)} · {ev.venueName || 'Lieu à définir'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-medium text-[#5A5766]">
                      {EVENT_STATUS_LABELS[ev.status]}
                    </span>
                    <Link
                      to={`/invitations?eventId=${ev.id}`}
                      className="inline-flex min-h-[34px] items-center rounded-lg border border-[#E6E3EE] bg-white px-2.5 py-1 text-xs font-medium text-[#6B35C4] hover:border-[#6B35C4]"
                    >
                      Studio
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Accès rapides aux modules */}
      <section aria-label="Accès rapides aux modules" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-[#111115]">
              Accès rapides aux modules
            </h3>
            <p className="text-xs text-[#5A5766]">
              Accédez directement aux espaces fonctionnels autorisés pour votre rôle.
            </p>
          </div>
          <span className="text-xs text-[#5A5766] tabular-nums">
            {visibleQuickModules.length} modules
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          {visibleQuickModules.map((mod) => (
            <Link
              key={mod.to}
              to={mod.to}
              className="group rounded-xl border border-[#E6E3EE] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#6B35C4] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4]"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3EEFC] text-[#6B35C4]">
                    {mod.icon}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#8E899B] group-hover:text-[#6B35C4] group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[#111115]">{mod.label}</h4>
                  <p className="mt-1 text-xs text-[#5A5766] leading-relaxed">
                    {mod.description}
                  </p>
                </div>
              </div>
              <p className="text-[11px] font-medium text-[#757184] pt-2 border-t border-[#F1EFF6]">
                {mod.status}
              </p>
            </Link>
          ))}
        </div>
      </section>

      {/* Activité récente + État sécurité & infrastructure */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Activité récente */}
        <section
          className={`${isSuperAdmin ? 'lg:col-span-7' : 'lg:col-span-12'} rounded-xl border border-[#E6E3EE] bg-white overflow-hidden`}
        >
          <div className="flex items-center justify-between gap-4 border-b border-[#E6E3EE] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Activity className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Activité récente (Journal d’audit)
              </h3>
            </div>
            <span className="text-xs text-[#5A5766] tabular-nums">
              {auditLogs.length} entrée{auditLogs.length > 1 ? 's' : ''}
            </span>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              <div className="h-10 rounded-lg bg-[#F8F7FA]" />
              <div className="h-10 rounded-lg bg-[#F8F7FA]" />
              <div className="h-10 rounded-lg bg-[#F8F7FA]" />
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-medium text-[#111115]">
                Aucune activité enregistrée
              </p>
              <p className="mt-1 text-xs text-[#5A5766] max-w-md mx-auto leading-relaxed">
                Les opérations effectuées (création d’événements, duplications, archivages,
                affectations) apparaîtront ici depuis la table{' '}
                <span className="font-mono">audit_logs</span>.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Action</th>
                    <th className="px-4 py-3 font-medium">Acteur</th>
                    <th className="px-4 py-3 font-medium">Cible</th>
                    <th className="px-5 py-3 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E3EE]">
                  {auditLogs.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F8F7FA]/80 transition-colors">
                      <td className="px-5 py-3 font-mono font-medium text-[#111115] whitespace-nowrap">
                        {item.action}
                      </td>
                      <td className="px-4 py-3 text-[#5A5766] truncate max-w-[180px]">
                        {item.actorEmail}
                      </td>
                      <td className="px-4 py-3 text-[#5A5766] font-mono whitespace-nowrap">
                        {item.targetCollection}
                      </td>
                      <td className="px-5 py-3 text-right text-[#5A5766] tabular-nums whitespace-nowrap">
                        {item.createdAt
                          ? new Date(item.createdAt).toLocaleString('fr-FR', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* État sécurité & infrastructure (SUPER_ADMIN) */}
        {isSuperAdmin && (
          <section className="lg:col-span-5 rounded-xl border border-[#E6E3EE] bg-white p-5 space-y-4">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Sécurité et état de la plateforme
              </h3>
            </div>

            <dl className="divide-y divide-[#E6E3EE] text-xs">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5A5766]">Serveur API Node.js</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-[#16A34A]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{health?.status === 'ok' ? 'Opérationnel' : 'Vérification...'}</span>
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5A5766]">Session Supabase vérifiée</dt>
                <dd className="font-mono text-[#111115]">
                  {serverSession?.emailVerified ? 'Vérifié' : 'Non vérifié'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5A5766]">Projet Supabase</dt>
                <dd className="font-mono text-[#111115] truncate max-w-[190px]">
                  {health?.supabaseProjectRef ?? health?.projectId ?? '—'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5A5766]">Base PostgreSQL (Supabase)</dt>
                <dd className="font-mono text-[#111115] truncate max-w-[190px]">
                  {health?.supabaseConfigured ? 'Connectée (RLS actif)' : 'Non configurée'}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5A5766]">Rôle actif</dt>
                <dd className="font-mono font-medium text-[#6B35C4]">
                  {profile?.role ?? '—'}
                </dd>
              </div>
            </dl>
          </section>
        )}
      </div>

      {/* Modèle de données de référence (SUPER_ADMIN uniquement) */}
      {isSuperAdmin && (
        <section className="rounded-xl border border-[#E6E3EE] bg-white overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E6E3EE] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <Database className="h-4 w-4 text-[#6B35C4] shrink-0" />
              <div>
                <h3 className="text-sm font-semibold text-[#111115]">
                  Modèle de données PostgreSQL (Supabase)
                </h3>
                <p className="text-xs text-[#5A5766] tabular-nums">
                  {filteredCollections.length} sur {collections.length} entités documentées
                </p>
              </div>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="h-3.5 w-3.5 text-[#8E899B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={collectionFilter}
                onChange={(e) => setCollectionFilter(e.target.value)}
                placeholder="Filtrer les entités..."
                aria-label="Filtrer les entités documentées"
                className="w-full rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] pl-8 pr-3 py-2 text-xs text-[#111115] placeholder:text-[#8E899B] focus:bg-white focus:outline-none focus:border-[#6B35C4] focus:ring-2 focus:ring-[#6B35C4]/15"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E6E3EE] bg-[#F8F7FA] text-[#5A5766]">
                <tr>
                  <th className="px-5 py-3 font-medium">Entité / Chemin</th>
                  <th className="px-4 py-3 font-medium">Entité</th>
                  <th className="px-4 py-3 font-medium">Responsabilité</th>
                  <th className="px-5 py-3 font-medium">Champs requis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E3EE]">
                {filteredCollections.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-[#5A5766]">
                      Aucune collection ne correspond à « {collectionFilter} ».
                    </td>
                  </tr>
                ) : (
                  filteredCollections.map((col) => (
                    <tr key={col.path} className="hover:bg-[#F8F7FA]/80 transition-colors">
                      <td className="px-5 py-3 font-mono font-medium text-[#6B35C4] whitespace-nowrap">
                        {col.path}
                      </td>
                      <td className="px-4 py-3 font-medium text-[#111115] whitespace-nowrap">
                        {col.entityName}
                      </td>
                      <td className="px-4 py-3 text-[#5A5766] min-w-[240px]">
                        {col.description}
                      </td>
                      <td className="px-5 py-3 font-mono text-[#5A5766]">
                        {col.requiredFields.join(', ')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
