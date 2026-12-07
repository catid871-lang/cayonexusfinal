import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Clock, Database, Shield } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { UserRole } from '../types/domain';

interface ModulePlaceholderPageProps {
  title: string;
  phaseLabel: string;
  summary: string;
  plannedCapabilities: string[];
  collections: string[];
  securityNote: string;
  icon?: React.ReactNode;
}

export const ModulePlaceholderPage: React.FC<ModulePlaceholderPageProps> = ({
  title,
  phaseLabel,
  summary,
  plannedCapabilities,
  collections,
  securityNote,
  icon,
}) => {
  const { profile } = useAuth();
  const canReturnToOverview = profile?.role === UserRole.SUPER_ADMIN;

  return (
    <div className="space-y-6">
      {/* En-tête de module */}
      <div className="rounded-2xl border border-[#E6E3EE] bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-start gap-4 min-w-0">
          {icon && (
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#F3EEFC] text-[#6B35C4]"
              aria-hidden="true"
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A5766]">
              <span className="font-semibold text-[#6B35C4]">En préparation</span>
              <span aria-hidden="true">·</span>
              <span>{phaseLabel}</span>
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-semibold tracking-tight text-[#111115]">
              {title}
            </h2>
            <p className="mt-2 text-sm text-[#5A5766] leading-relaxed max-w-2xl">
              {summary}
            </p>
          </div>
        </div>

        {canReturnToOverview && (
          <Link
            to="/tableau-de-bord"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#E6E3EE] bg-white px-4 py-2 text-xs font-medium text-[#111115] hover:border-[#6B35C4] hover:text-[#6B35C4] transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Vue d’ensemble</span>
          </Link>
        )}
      </div>

      {/* Grille de spécification du module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl border border-[#E6E3EE] bg-white p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Clock className="h-4 w-4 text-[#6B35C4]" />
            <h3 className="text-sm font-semibold text-[#111115]">
              Statut : Module en préparation
            </h3>
          </div>

          <p className="text-sm text-[#5A5766] leading-relaxed">
            Ce module fait partie de l’architecture officielle de Cayo Nexus. Son
            interface opérationnelle sera activée dans la phase dédiée, sans aucune
            simulation ni données fictives à ce stade.
          </p>

          <div className="border-t border-[#E6E3EE] pt-4">
            <h4 className="text-xs font-semibold text-[#111115] mb-3">
              Fonctionnalités métier prévues
            </h4>
            <ul className="space-y-2.5">
              {plannedCapabilities.map((cap) => (
                <li
                  key={cap}
                  className="flex items-start gap-2.5 text-sm text-[#3F3C4A] leading-relaxed"
                >
                  <Check className="h-4 w-4 text-[#6B35C4] shrink-0 mt-0.5" />
                  <span>{cap}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-xl border border-[#E6E3EE] bg-white p-6 space-y-3">
            <div className="flex items-center gap-2.5">
              <Database className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Tables Supabase associées
              </h3>
            </div>
            <div className="divide-y divide-[#E6E3EE]">
              {collections.map((col) => (
                <div
                  key={col}
                  className="py-2.5 font-mono text-xs text-[#111115] flex items-center justify-between"
                >
                  <span>/{col}</span>
                  <span className="font-sans text-[#5A5766]">Sécurisée</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E6E3EE] bg-white p-6 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <Shield className="h-4 w-4 text-[#6B35C4]" />
              <h3 className="text-sm font-semibold text-[#111115]">
                Contrôle et sécurité prévus
              </h3>
            </div>
            <p className="text-xs text-[#5A5766] leading-relaxed">{securityNote}</p>
          </div>
        </section>
      </div>
    </div>
  );
};
