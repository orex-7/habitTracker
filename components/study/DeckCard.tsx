'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { setDeckArchived, deleteDeck } from '@/app/(app)/study/decks/actions';
import type { DeckSummary } from '@/lib/decks';

export function DeckCard({ deck }: { deck: DeckSummary }) {
  const [pending, startTransition] = useTransition();
  const archived = deck.archivedAt !== null;

  return (
    <div
      className={`flex items-center justify-between gap-4 rounded-lg border border-ink-700 bg-ink-850 p-4 ${
        archived ? 'opacity-50' : ''
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className="h-9 w-9 shrink-0 rounded-full"
          style={{ backgroundColor: `${deck.color}33`, border: `2px solid ${deck.color}` }}
        />
        <div className="min-w-0">
          <Link
            href={`/study/decks/${deck.id}`}
            className="block truncate font-medium text-ink-100 hover:underline"
          >
            {deck.name}
          </Link>
          <p className="text-xs text-ink-400">
            {deck.total} cartões · {deck.counts.new} novos · {deck.counts.learning} aprendendo ·{' '}
            {deck.counts.review} revisão
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 text-sm">
        <span className="rounded bg-ink-800 px-2 py-1 text-xs text-ink-300" title="Vencidos hoje">
          {deck.dueToday} hoje
        </span>
        <Link
          href={`/study/decks/${deck.id}`}
          className="rounded border border-ink-600 px-2 py-1 text-ink-100 hover:bg-ink-800"
        >
          Ver
        </Link>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(() => void setDeckArchived(deck.id, !archived))}
          className="rounded border border-ink-600 px-2 py-1 text-ink-100 hover:bg-ink-800 disabled:opacity-50"
        >
          {archived ? 'Reativar' : 'Arquivar'}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (confirm(`Excluir "${deck.name}" e todos os cartões?`)) {
              startTransition(() => void deleteDeck(deck.id));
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
