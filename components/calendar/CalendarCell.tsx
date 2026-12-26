'use client';

import { formatDisplay } from '@/lib/dates';
import type { GridDay, Occurrence } from '@/lib/calendar';

interface CalendarCellProps {
  day: GridDay;
  occurrences: Occurrence[];
  /** Se é o dia de hoje (yyyy-MM-dd). */
  isToday?: boolean;
  onDayClick: (date: string) => void;
  onEventClick: (eventId: string) => void;
}

/** Formata minutos desde a meia-noite como HH:MM. */
export function formatMinutes(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

export function CalendarCell({
  day,
  occurrences,
  isToday,
  onDayClick,
  onEventClick,
}: CalendarCellProps) {
  const dayNumber = Number(day.date.slice(8, 10));

  return (
    <div
      className={`relative flex min-h-24 flex-col gap-1 rounded border p-1.5 ${
        day.inMonth ? 'border-ink-700 bg-ink-850' : 'border-ink-800 bg-ink-900 opacity-50'
      } ${isToday ? 'ring-2 ring-heat-4' : ''}`}
    >
      {/* Área clicável cobrindo a célula: clicar em qualquer espaço vazio cria
          um evento nesse dia. Os chips de evento ficam por cima (z-10). */}
      <button
        type="button"
        onClick={() => onDayClick(day.date)}
        aria-label={`Criar evento em ${formatDisplay(day.date)}`}
        aria-current={isToday ? 'date' : undefined}
        data-date={day.date}
        className="absolute inset-0 z-0 rounded text-left focus-visible:ring-2 focus-visible:ring-ink-100"
      />

      <span
        className={`relative z-10 self-start px-1 text-xs ${
          isToday ? 'font-semibold text-heat-4' : 'text-ink-400'
        }`}
      >
        {dayNumber}
      </span>

      <ul className="relative z-10 flex flex-col gap-0.5">
        {occurrences.map((occ, i) => {
          const isStudy = occ.kind === 'study';
          const done = isStudy && occ.doneAt != null;
          return (
            <li key={`${occ.eventId}-${i}`}>
              <button
                type="button"
                onClick={() => onEventClick(occ.eventId)}
                title={`${occ.title}${occ.startMinutes != null ? ` · ${formatMinutes(occ.startMinutes)}` : ''}${
                  done ? ' · concluído' : ''
                }`}
                data-event-id={occ.eventId}
                className={`w-full truncate rounded px-1 py-0.5 text-left text-[11px] text-ink-100 ${
                  done ? 'line-through opacity-60' : ''
                }`}
                style={{ backgroundColor: `${occ.color}33`, borderLeft: `2px solid ${occ.color}` }}
              >
                {done && <span className="mr-0.5" aria-hidden>✓</span>}
                {isStudy && !done && <span className="mr-0.5" aria-hidden>📖</span>}
                {occ.startMinutes != null && (
                  <span className="mr-1 text-ink-400">{formatMinutes(occ.startMinutes)}</span>
                )}
                {occ.title}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
