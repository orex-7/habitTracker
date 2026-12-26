'use client';

import { useMemo, useState } from 'react';
import type { GridDay, Occurrence } from '@/lib/calendar';
import { useToday } from '@/lib/useToday';
import { MonthNav } from './MonthNav';
import { CalendarCell } from './CalendarCell';
import { EventModal, type EventFormValues, type DeckOption } from './EventModal';

const WEEKDAY_LABELS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

interface MonthCalendarProps {
  monthKey: string; // yyyy-MM
  anchorDayKey: string; // yyyy-MM-dd (para alternar para a semana)
  grid: GridDay[][];
  occurrencesByDay: Record<string, Occurrence[]>;
  /** Mapa de eventos por id, para abrir o modal em modo edição. */
  eventsById: Record<string, EventFormValues>;
  decks: DeckOption[];
}

export function MonthCalendar({
  monthKey,
  anchorDayKey,
  grid,
  occurrencesByDay,
  eventsById,
  decks,
}: MonthCalendarProps) {
  const today = useToday();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(`${monthKey}-01`);
  const [editingId, setEditingId] = useState<string | null>(null);

  const editingEvent = useMemo(
    () => (editingId ? (eventsById[editingId] ?? null) : null),
    [editingId, eventsById],
  );

  const openCreate = (date: string) => {
    setEditingId(null);
    setSelectedDate(date);
    setModalOpen(true);
  };

  const openEdit = (eventId: string) => {
    setEditingId(eventId);
    setModalOpen(true);
  };

  const close = () => setModalOpen(false);

  return (
    <div className="flex flex-col gap-4">
      <MonthNav view="month" monthKey={monthKey} anchorDayKey={anchorDayKey} />

      <div className="grid grid-cols-7 gap-1" role="grid" aria-label="Calendário do mês">
        {WEEKDAY_LABELS.map((d) => (
          <div key={d} className="pb-1 text-center text-xs uppercase text-ink-400">
            {d}
          </div>
        ))}

        {grid.flat().map((day) => (
          <CalendarCell
            key={day.date}
            day={day}
            occurrences={occurrencesByDay[day.date] ?? []}
            isToday={day.date === today}
            onDayClick={openCreate}
            onEventClick={openEdit}
          />
        ))}
      </div>

      <EventModal
        open={modalOpen}
        onClose={close}
        initialDate={selectedDate}
        event={editingEvent}
        decks={decks}
      />
    </div>
  );
}
