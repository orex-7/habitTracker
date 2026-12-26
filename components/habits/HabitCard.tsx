'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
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

const MENU_ITEM_CLASS =
  'block w-full px-3 py-2 text-left text-sm text-ink-100 hover:bg-ink-800';

export function HabitCard({ habit }: { habit: HabitCardData }) {
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const archived = habit.archivedAt !== null;

  useEffect(() => {
    if (!open) return;

    const onClickAway = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };

    document.addEventListener('mousedown', onClickAway);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickAway);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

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

      <div ref={menuRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Ações de ${habit.name}`}
          className="flex h-9 w-9 items-center justify-center rounded border border-ink-600 text-ink-300 hover:bg-ink-800 hover:text-ink-100"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="12" cy="5" r="2" />
            <circle cx="12" cy="12" r="2" />
            <circle cx="12" cy="19" r="2" />
          </svg>
        </button>

        {open && (
          <div
            role="menu"
            className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-xl"
          >
            <Link
              href={`/habits/${habit.id}`}
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => setOpen(false)}
            >
              Ver
            </Link>
            <Link
              href={`/habits/${habit.id}/edit`}
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => setOpen(false)}
            >
              Editar
            </Link>
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                startTransition(() => void setArchived(habit.id, !archived));
              }}
              className={`${MENU_ITEM_CLASS} disabled:opacity-50`}
            >
              {archived ? 'Reativar' : 'Arquivar'}
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                if (confirm(`Excluir "${habit.name}" e todos os registros?`)) {
                  startTransition(() => void deleteHabit(habit.id));
                }
              }}
              className="block w-full px-3 py-2 text-left text-sm text-red-400 hover:bg-red-950 disabled:opacity-50"
            >
              Excluir
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
