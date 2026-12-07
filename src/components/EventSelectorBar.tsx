import React from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Plus } from 'lucide-react';
import { EVENT_STATUS_LABELS, type CayoEventRecord } from '../types/domain';

interface EventSelectorBarProps {
  events: CayoEventRecord[];
  selectedEventId: string;
  onSelectEvent: (eventId: string) => void;
  loading?: boolean;
  label?: string;
}

export const EventSelectorBar: React.FC<EventSelectorBarProps> = ({
  events,
  selectedEventId,
  onSelectEvent,
  loading = false,
  label = 'Événement actif',
}) => {
  if (loading) {
    return (
      <div className="rounded-xl border border-[#E6E3EE] bg-white p-4 flex items-center justify-between gap-4">
        <div className="h-5 w-48 rounded bg-[#F8F7FA]" />
        <div className="h-10 w-64 rounded-lg bg-[#F8F7FA]" />
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-[#E6E3EE] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFC] text-[#6B35C4]">
            <CalendarDays className="h-5 w-5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-[#111115]">
              Aucun événement disponible
            </h3>
            <p className="mt-0.5 text-xs text-[#5A5766]">
              Créez d’abord un événement (ou demandez une affectation à un Super Administrateur)
              pour gérer ce module.
            </p>
          </div>
        </div>
        <Link
          to="/evenements"
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg bg-[#6B35C4] px-4 py-2 text-xs font-medium text-white hover:bg-[#5828A8] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Aller aux Événements</span>
        </Link>
      </div>
    );
  }

  const current = events.find((e) => e.id === selectedEventId) ?? events[0];

  return (
    <div className="rounded-xl border border-[#E6E3EE] bg-white px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EEFC] text-[#6B35C4]">
          <CalendarDays className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-[#757184]">{label}</p>
          <p className="text-sm font-semibold text-[#111115] truncate">
            {current.title}{' '}
            <span className="font-normal text-xs text-[#5A5766]">
              · {EVENT_STATUS_LABELS[current.status]}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <label htmlFor="event-selector-select" className="sr-only">
          Sélectionner un événement
        </label>
        <select
          id="event-selector-select"
          value={selectedEventId || current.id}
          onChange={(e) => onSelectEvent(e.target.value)}
          className="min-h-[40px] w-full sm:w-72 rounded-lg border border-[#E6E3EE] bg-[#F8F7FA] px-3 py-2 text-xs font-medium text-[#111115] focus:bg-white focus:outline-none focus:border-[#6B35C4] focus:ring-2 focus:ring-[#6B35C4]/15"
        >
          {events.map((ev) => (
            <option key={ev.id} value={ev.id}>
              {ev.title} ({EVENT_STATUS_LABELS[ev.status]})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
