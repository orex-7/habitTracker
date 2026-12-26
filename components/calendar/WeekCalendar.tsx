'use client';

import { useMemo, useState } from 'react';
import { formatDisplay } from '@/lib/dates';
import {
  blockPosition,
  GRID_HOURS,
  GRID_START_HOUR,
  type GridDay,
  type Occurrence,
  type StudySummary as StudySummaryData,
} from '@/lib/calendar';
import { useToday } from '@/lib/useToday';
import { MonthNav } from './MonthNav';
import { EventModal, type EventFormValues, type DeckOption } from './EventModal';
import { StudySummary } from './StudySummary';

const WEEKDAY_LABELS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
/** Altura em px de uma hora no eixo vertical do time-grid. */
const HOUR_HEIGHT = 40;

interface WeekCalendarProps {
  monthKey: string; // yyyy-MM (para alternar de volta ao mês)
  anchorDayKey: string; // yyyy-MM-dd
  days: GridDay[]; // 7 dias (dom→sáb)
  occurrencesByDay: Record<string, Occurrence[]>;
  eventsById: Record<string, EventFormValues>;
  decks: DeckOption[];
  summary: StudySummaryData;
}

/** Formata minutos desde a meia-noite como HH:MM. */
export function formatMinutes(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

const GRID_BODY_HEIGHT = GRID_HOURS * HOUR_HEIGHT;

export function WeekCalendar({
  monthKey,
  anchorDayKey,
  days,
  occurrencesByDay,
  eventsById,
  decks,
  summary,
}: WeekCalendarProps) {
  const today = useToday();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>(anchorDayKey);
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

  const hours = useMemo(
    () => Array.from({ length: GRID_HOURS }, (_, i) => GRID_START_HOUR + i),
    [],
  );

  return (
    <div className="flex flex-col gap-4">
      <MonthNav view="week" monthKey={monthKey} anchorDayKey={anchorDayKey} />

      <StudySummary summary={summary} />

      <div className="overflow-x-auto">
        <div className="min-w-[640px]" role="grid" aria-label="Calendário da semana">
          {/* Cabeçalho: rótulos dos dias + faixa "o dia todo". */}
          <div className="grid grid-cols-[3rem_repeat(7,1fr)]">
            <div aria-hidden />
            {days.map((day, i) => {
              const isToday = day.date === today;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => openCreate(day.date)}
                  aria-label={`Criar evento em ${formatDisplay(day.date)}`}
                  aria-current={isToday ? 'date' : undefined}
                  data-date={day.date}
                  className={`flex flex-col items-center rounded px-1 py-1 text-center ${
                    isToday ? 'text-heat-4' : 'text-ink-300 hover:text-ink-100'
                  }`}
                >
                  <span className="text-xs uppercase">{WEEKDAY_LABELS[i]}</span>
                  <span className={`text-sm font-semibold ${isToday ? '' : 'text-ink-100'}`}>
                    {Number(day.date.slice(8, 10))}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Faixa de eventos sem horário (dia inteiro). */}
          <div className="grid grid-cols-[3rem_repeat(7,1fr)] border-b border-ink-700">
            <div className="px-1 py-1 text-right text-[10px] uppercase text-ink-400">Dia</div>
            {days.map((day) => {
              const allDay = (occurrencesByDay[day.date] ?? []).filter(
                (o) => o.startMinutes == null,
              );
              return (
                <div key={day.date} className="flex min-h-6 flex-col gap-0.5 px-0.5 py-1">
                  {allDay.map((occ, idx) => (
                    <button
                      key={`${occ.eventId}-${idx}`}
                      type="button"
                      onClick={() => openEdit(occ.eventId)}
                      data-event-id={occ.eventId}
                      title={`${occ.title} · dia inteiro`}
                      className="truncate rounded px-1 py-0.5 text-left text-[11px] text-ink-100"
                      style={{ backgroundColor: `${occ.color}33`, borderLeft: `2px solid ${occ.color}` }}
                    >
                      {occ.title}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Corpo: eixo de horas + 7 colunas com blocos posicionados. */}
          <div className="grid grid-cols-[3rem_repeat(7,1fr)]">
            <div className="relative" style={{ height: GRID_BODY_HEIGHT }}>
              {hours.map((h) => (
                <div
                  key={h}
                  className="absolute right-1 -translate-y-1/2 text-[10px] text-ink-400"
                  style={{ top: (h - GRID_START_HOUR) * HOUR_HEIGHT }}
                >
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>

            {days.map((day) => {
              const timed = (occurrencesByDay[day.date] ?? []).filter(
                (o) => o.startMinutes != null,
              );
              const isToday = day.date === today;
              return (
                <div
                  key={day.date}
                  className={`relative border-l border-ink-800 ${isToday ? 'bg-ink-850' : ''}`}
                  style={{ height: GRID_BODY_HEIGHT }}
                >
                  {/* linhas de hora */}
                  {hours.map((h) => (
                    <div
                      key={h}
                      aria-hidden
                      className="absolute left-0 right-0 border-t border-ink-800/60"
                      style={{ top: (h - GRID_START_HOUR) * HOUR_HEIGHT }}
                    />
                  ))}

                  {timed.map((occ, idx) => {
                    const pos = blockPosition(occ, HOUR_HEIGHT);
                    if (!pos) return null;
                    const isStudy = occ.kind === 'study';
                    const done = isStudy && occ.doneAt != null;
                    return (
                      <button
                        key={`${occ.eventId}-${idx}`}
                        type="button"
                        onClick={() => openEdit(occ.eventId)}
                        data-event-id={occ.eventId}
                        title={`${occ.title} · ${formatMinutes(occ.startMinutes!)}${
                          occ.endMinutes != null ? `–${formatMinutes(occ.endMinutes)}` : ''
                        }${done ? ' · concluído' : ''}`}
                        className={`absolute left-0.5 right-0.5 overflow-hidden rounded px-1 py-0.5 text-left text-[11px] text-ink-100 ${
                          done ? 'opacity-60 line-through' : ''
                        }`}
                        style={{
                          top: pos.top,
                          height: pos.height,
                          backgroundColor: `${occ.color}33`,
                          borderLeft: `3px solid ${occ.color}`,
                        }}
                      >
                        <span className="block truncate font-medium">
                          {done && <span aria-hidden>✓ </span>}
                          {isStudy && !done && <span aria-hidden>📖 </span>}
                          {occ.title}
                        </span>
                        <span className="block truncate text-[10px] text-ink-400">
                          {formatMinutes(occ.startMinutes!)}
                          {occ.endMinutes != null ? `–${formatMinutes(occ.endMinutes)}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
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
