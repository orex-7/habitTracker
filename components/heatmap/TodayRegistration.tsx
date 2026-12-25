'use client';

import { useState } from 'react';
import { LogModal } from './LogModal';
import { useToday } from '@/lib/useToday';

interface TodayRegistrationProps {
  habitId: string;
  habitName: string;
  dailyTarget: number;
  /** Mapa yyyy-MM-dd -> { value, note }. */
  logsByDay: Record<string, { value: number; note: string | null }>;
}

/**
 * Registro do dia atual. O "dia" é resolvido no navegador (fuso do usuário),
 * evitando o deslocamento quando o servidor roda em outro fuso.
 */
export function TodayRegistration({
  habitId,
  habitName,
  dailyTarget,
  logsByDay,
}: TodayRegistrationProps) {
  const [open, setOpen] = useState(false);
  const today = useToday();

  const todayLog = today ? logsByDay[today] : undefined;
  const hasValue = (todayLog?.value ?? 0) > 0;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-ink-700 bg-ink-850 p-4">
      <p className="text-sm text-ink-300">
        Meta: {dailyTarget}/dia
        {today && hasValue && (
          <span className="ml-2 rounded bg-ink-700 px-2 py-0.5 text-xs text-heat-4">
            hoje: {todayLog?.value}
          </span>
        )}
      </p>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!today}
        className="rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4 disabled:opacity-50"
      >
        {hasValue ? 'Editar registro de hoje' : 'Registrar hoje'}
      </button>

      {today && (
        <LogModal
          open={open}
          onClose={() => setOpen(false)}
          habitId={habitId}
          habitName={habitName}
          day={today}
          currentValue={todayLog?.value ?? 0}
          dailyTarget={dailyTarget}
          currentNote={todayLog?.note}
        />
      )}
    </div>
  );
}
