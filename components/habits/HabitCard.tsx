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
      className={`flex items-center justify-between gap-4 rounded-lg border border-ink-700 bg-ink-850 p-4 ${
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

      <div className="flex shrink-0 items-center gap-2 text-sm">
        <Link
          href={`/habits/${habit.id}`}
          className="rounded border border-ink-600 px-2 py-1 text-ink-100 hover:bg-ink-800"
        >
          Ver
        </Link>
        <Link
          href={`/habits/${habit.id}/edit`}
          className="rounded border border-ink-600 px-2 py-1 text-ink-100 hover:bg-ink-800"
        >
          Editar
        </Link>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => void setArchived(habit.id, !archived))}
          className="rounded border border-ink-600 px-2 py-1 text-ink-100 hover:bg-ink-800 disabled:opacity-50"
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
          className="rounded border border-red-900 px-2 py-1 text-red-400 hover:bg-red-950 disabled:opacity-50"
        >
          Excluir
        </button>
      </div>
    </div>
  );
}
