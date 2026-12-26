'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { setArchived, deleteHabit } from '@/app/(app)/habits/actions';

export interface HabitCardData {
  id: string;
  name: string;
  color: string;
  icon: string | null;
  targetFrequency: string;
  dailyTarget: number;
  archivedAt: Date | null;
}

const FREQUENCY_SHORT: Record<string, string> = {
  daily: 'diário',
  weekly3: '3x/semana',
  weekly: '1x/semana',
};

export function HabitCard({ habit }: { habit: HabitCardData }) {
  const [pending, startTransition] = useTransition();
  const archived = habit.archivedAt !== null;

  return (
    <div
      className={`flex flex-col gap-3 rounded-lg border border-ink-700 bg-ink-850 p-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4 ${
        archived ? 'opacity-50' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg"
          style={{ backgroundColor: `${habit.color}22` }}
        >
          {habit.icon ?? '●'}
        </span>
        <div className="min-w-0">
          <Link
            href={`/habits/${habit.id}`}
            className="block truncate font-medium text-ink-100 hover:underline"
          >
            {habit.name}
          </Link>
          <p className="text-xs text-ink-400">
            {FREQUENCY_SHORT[habit.targetFrequency] ?? habit.targetFrequency} · meta{' '}
            {habit.dailyTarget}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm sm:shrink-0">
        <Link
          href={`/habits/${habit.id}`}
          className="flex-1 rounded border border-ink-600 px-3 py-2 text-center text-ink-100 hover:bg-ink-800 sm:flex-none sm:px-2 sm:py-1"
        >
          Ver
        </Link>
        <Link
          href={`/habits/${habit.id}/edit`}
          className="flex-1 rounded border border-ink-600 px-3 py-2 text-center text-ink-100 hover:bg-ink-800 sm:flex-none sm:px-2 sm:py-1"
        >
          Editar
        </Link>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => void setArchived(habit.id, !archived))}
          className="flex-1 rounded border border-ink-600 px-3 py-2 text-ink-100 hover:bg-ink-800 disabled:opacity-50 sm:flex-none sm:px-2 sm:py-1"
        >
          {archived ? 'Reativar' : 'Arquivar'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (confirm(`Excluir "${habit.name}" e todos os registros?`)) {
              startTransition(() => void deleteHabit(habit.id));
            }
          }}
          className="flex-1 rounded border border-red-900 px-3 py-2 text-red-400 hover:bg-red-950 disabled:opacity-50 sm:flex-none sm:px-2 sm:py-1"
        >
          Excluir
        </button>
      </div>
    </div>
  );
}
