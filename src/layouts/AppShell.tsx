import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  QrCode,
  Settings,
  ShieldCheck,
  Table2,
  Users,
  Wine,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { LAST_ROUTE_STORAGE_KEY, useAuth } from '../hooks/useAuth';
import { writeSafeStorageItem } from '../lib/supabase/client';
import { ROLE_LABELS, UserRole } from '../types/domain';
import { BrandMark } from '../components/BrandMark';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface NavItemConfig {
  to: string;
  label: string;
  icon: React.ReactNode;
  allowedRoles: UserRole[];
}

interface NavCategoryConfig {
  id: string;
  label: string;
  items: NavItemConfig[];
}

const NAV_CATEGORIES: NavCategoryConfig[] = [
  {
    id: 'pilotage',
    label: 'Pilotage',
    items: [
      {
        to: '/tableau-de-bord',
        label: "Vue d'ensemble",
        icon: <LayoutDashboard className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
    ],
  },
  {
    id: 'events-clients',
    label: 'Événements et clients',
    items: [
      {
        to: '/evenements',
        label: 'Événements',
        icon: <CalendarDays className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
      {
        to: '/clients',
        label: 'Clients',
        icon: <Building2 className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
    ],
  },
  {
    id: 'invitations-salle',
    label: 'Invitations et salle',
    items: [
      {
        to: '/invitations',
        label: 'Invitations',
        icon: <Mail className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
      {
        to: '/invites',
        label: 'Invités',
        icon: <Users className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
      {
        to: '/tables',
        label: 'Plan de table',
        icon: <Table2 className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
    ],
  },
  {
    id: 'service-contenu',
    label: 'Contenu et réception',
    items: [
      {
        to: '/programme',
        label: 'Programme',
        icon: <CalendarClock className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
      {
        to: '/boissons',
        label: 'Boissons',
        icon: <Wine className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
      {
        to: '/livre-dor',
        label: "Livre d'or",
        icon: <BookOpen className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
    ],
  },
  {
    id: 'operations-agence',
    label: 'Contrôle et agence',
    items: [
      {
        to: '/smart-scan',
        label: 'Smart Scan',
        icon: <QrCode className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER, UserRole.GATEKEEPER],
      },
      {
        to: '/equipe',
        label: 'Équipe',
        icon: <ShieldCheck className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN],
      },
      {
        to: '/parametres',
        label: 'Paramètres',
        icon: <Settings className="h-4 w-4 shrink-0" />,
        allowedRoles: [UserRole.SUPER_ADMIN, UserRole.EVENT_MANAGER],
      },
    ],
  },
];

function getInitials(name?: string | null): string {
  if (!name) return 'CN';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (profile && location.pathname && location.pathname !== '/') {
      writeSafeStorageItem(
        LAST_ROUTE_STORAGE_KEY,
        `${location.pathname}${location.search}${location.hash}`,
      );
    }
  }, [profile, location.pathname, location.search, location.hash]);

  const visibleCategories = NAV_CATEGORIES.map((category) => ({
    ...category,
    items: category.items.filter((item) =>
      profile ? item.allowedRoles.includes(profile.role as UserRole) : false,
    ),
  })).filter((category) => category.items.length > 0);

  const allVisibleItems = visibleCategories.flatMap((c) => c.items);
  const currentNav = allVisibleItems.find((item) =>
    location.pathname.startsWith(item.to),
  );

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  };

  const renderSidebarLinks = (onNavigate?: () => void) => (
    <nav
      className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
      aria-label="Navigation principale"
    >
      {visibleCategories.map((category) => (
        <div key={category.id}>
          <p className="px-3 mb-1.5 text-xs font-medium text-[#757184]">
            {category.label}
          </p>
          <div className="space-y-0.5">
            {category.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4] ${
                    isActive
                      ? 'bg-[#6B35C4] text-white'
                      : 'text-[#3F3C4A] hover:bg-[#F3EEFC] hover:text-[#111115]'
                  }`
                }
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  const renderUserFooter = () => (
    <div className="border-t border-[#E6E3EE] p-4 space-y-3 bg-white">
      {profile && (
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFC] text-xs font-semibold text-[#6B35C4]"
            aria-hidden="true"
          >
            {getInitials(profile.displayName)}
          </div>
          <div className="min-w-0 text-xs leading-snug">
            <p className="font-semibold text-[#111115] truncate">{profile.displayName}</p>
            <p className="text-[#5A5766] truncate">{profile.email}</p>
            <p className="mt-0.5 font-medium text-[#6B35C4] truncate">
              {ROLE_LABELS[profile.role as UserRole]}
            </p>
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => void handleLogout()}
        disabled={signingOut}
        className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg border border-[#E6E3EE] bg-white px-3 py-2 text-xs font-medium text-[#111115] hover:border-[#111115] hover:bg-[#F8F7FA] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4]"
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" />
        <span>{signingOut ? 'Déconnexion...' : 'Déconnexion'}</span>
      </button>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F7FA] text-[#111115] flex flex-col lg:flex-row">
      {/* Barre latérale Desktop */}
      <aside className="hidden lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col border-r border-[#E6E3EE] bg-white sticky top-0 h-screen">
        <div className="flex h-16 items-center px-5 border-b border-[#E6E3EE]">
          <BrandMark />
        </div>

        {renderSidebarLinks()}
        {renderUserFooter()}
      </aside>

      {/* Tiroir mobile Android */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-black/50"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 flex w-[280px] max-w-[84vw] flex-col bg-white border-r border-[#E6E3EE] h-full"
            >
              <div className="flex h-14 items-center justify-between px-4 border-b border-[#E6E3EE]">
                <BrandMark />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fermer le menu"
                  className="flex h-11 w-11 items-center justify-center rounded-lg text-[#5A5766] hover:bg-[#F8F7FA] cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {renderSidebarLinks(() => setMobileMenuOpen(false))}
              {renderUserFooter()}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Zone de travail principale */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 lg:h-16 items-center justify-between gap-4 border-b border-[#E6E3EE] bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir la navigation"
              className="lg:hidden flex h-11 w-11 items-center justify-center rounded-lg border border-[#E6E3EE] text-[#111115] hover:bg-[#F8F7FA] shrink-0 cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="lg:hidden shrink-0">
              <BrandMark compact />
            </div>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden lg:inline text-[#5A5766] whitespace-nowrap">
                Cayo Nexus
              </span>
              <span className="hidden lg:inline text-[#C9C4D6]" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-[#111115] truncate">
                {currentNav?.label ?? 'Studio Agence'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />

            {profile && (
              <div className="hidden md:flex items-center gap-2.5 border-l border-[#E6E3EE] pl-3">
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFC] text-xs font-semibold text-[#6B35C4]"
                  aria-hidden="true"
                >
                  {getInitials(profile.displayName)}
                </div>
                <div className="flex items-center gap-2 text-xs text-[#5A5766]">
                  <span className="font-medium text-[#111115] whitespace-nowrap">
                    {profile.displayName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap">
                    {ROLE_LABELS[profile.role as UserRole]}
                  </span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={signingOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E6E3EE] bg-white px-3 py-1.5 text-xs font-medium text-[#111115] hover:border-[#111115] hover:bg-[#F8F7FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6B35C4]"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden sm:inline">
                {signingOut ? 'Déconnexion...' : 'Déconnexion'}
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1380px] w-full mx-auto">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
    </div>
  );
};
