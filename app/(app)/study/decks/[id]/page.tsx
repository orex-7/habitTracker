import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { formatDisplay, todayKey } from '@/lib/dates';
import { getForecast, getRetention } from '@/lib/decks';
import { ForecastBars } from '@/components/study/ForecastBars';
import { topOf } from './helpers';

export const dynamic = 'force-dynamic';

const STATE_LABEL: Record<string, string> = {
  new: 'novo',
  learning: 'aprendendo',
  review: 'revisão',
};

const TYPE_LABEL: Record<string, string> = {
  basic: 'básico',
  basic_reversed: 'invertido',
  cloze: 'cloze',
};

export default async function DeckDetailPage({
  params,
  searchParams,
}: {
  params: { id: string };
  searchParams: { leech?: string };
}) {
  const userId = await getCurrentUserId();
  const deck = await prisma.deck.findFirst({ where: { id: params.id, userId } });
  if (!deck) notFound();

  const [allNotes, forecast, retention] = await Promise.all([
    prisma.note.findMany({
      where: { deckId: deck.id },
      orderBy: { createdAt: 'asc' },
      include: {
        cards: { orderBy: { ordinal: 'asc' }, select: { id: true, ordinal: true, state: true, dueDate: true, lapses: true } },
      },
    }),
    getForecast(userId, todayKey(), deck.id),
    getRetention(userId, undefined, deck.id),
  ]);

  const onlyLeech = searchParams.leech === '1';
  const notes = onlyLeech
    ? allNotes.filter((n) => n.cards.some((c) => c.lapses >= deck.leechThreshold))
    : allNotes;
  const leechCount = allNotes.filter((n) => n.cards.some((c) => c.lapses >= deck.leechThreshold)).length;

  const retentionPct = Math.round(retention.overall * 100);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link href="/study" className="text-sm text-ink-400 hover:text-ink-100">
            ← Estudo
          </Link>
          <h1 className="flex items-center gap-2 text-xl font-semibold">
            <span aria-hidden className="inline-block h-4 w-4 rounded-full" style={{ backgroundColor: deck.color }} />
            {deck.name}
          </h1>
        </div>
        <div className="flex gap-2">
          <Link
            href={`/study/review?deck=${deck.id}`}
            className="rounded bg-heat-3 px-3 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
          >
            Estudar este deck
          </Link>
          <Link
            href={`/study/decks/${deck.id}/edit`}
            className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"
          >
            Editar deck
          </Link>
          <Link
            href={`/study/decks/${deck.id}/cards/new`}
            className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"
          >
            Novo cartão
          </Link>
        </div>
      </div>

      {deck.description && <p className="text-sm text-ink-400">{deck.description}</p>}

      <p className="text-xs text-ink-400">
        Agendador: {deck.scheduler === 'fsrs' ? 'FSRS' : 'SM-2'} · Limites diários:{' '}
        {deck.newPerDay === 0 ? 'novos ilimitados' : `${deck.newPerDay} novos`} ·{' '}
        {deck.reviewsPerDay === 0 ? 'revisões ilimitadas' : `${deck.reviewsPerDay} revisões`} · leech
        ≥ {deck.leechThreshold}
      </p>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-ink-700 bg-ink-850 p-4 sm:col-span-2">
          <h2 className="text-sm font-medium uppercase tracking-wide text-ink-400">
            Previsão (30 dias)
          </h2>
          <div className="mt-3">
            <ForecastBars points={forecast} />
          </div>
        </div>
        <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
          <p className="text-xs uppercase tracking-wide text-ink-400">Retenção</p>
          <p className="mt-1 text-2xl font-semibold text-ink-100">
            {retention.total === 0 ? '—' : `${retentionPct}%`}
          </p>
          <p className="text-xs text-ink-400">
            {retention.total === 0
              ? 'sem revisões ainda'
              : retention.total < 20
                ? `amostra pequena* (${retention.total})`
                : `${retention.total} revisões`}
          </p>
        </div>
      </section>

      {leechCount > 0 && (
        <div className="flex items-center gap-2 text-xs">
          <Link
            href={onlyLeech ? `/study/decks/${deck.id}` : `/study/decks/${deck.id}?leech=1`}
            className="rounded border border-red-800 px-2 py-1 text-red-300 hover:bg-red-950"
          >
            {onlyLeech ? 'Mostrar todos' : `Mostrar só leeches (${leechCount})`}
          </Link>
        </div>
      )}

      {notes.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-600 p-6 text-center text-ink-400">
          {onlyLeech ? 'Nenhum cartão marcado como leech.' : 'Nenhum cartão. Crie o primeiro em “Novo cartão”.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-ink-700">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-ink-850 text-left text-xs uppercase tracking-wide text-ink-400">
              <tr>
                <th className="px-4 py-2">Frente</th>
                <th className="px-4 py-2">Tipo</th>
                <th className="px-4 py-2">Cartões</th>
                <th className="px-4 py-2">Estado</th>
                <th className="px-4 py-2">Vence</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {notes.map((note) => {
                const fields = (note.fields ?? {}) as Record<string, unknown>;
                const primary = note.cards[0];
                const frontPreview =
                  typeof fields.front === 'string'
                    ? topOf(fields.front)
                    : typeof fields.text === 'string'
                      ? topOf(fields.text)
                      : '—';
                const maxLapses = note.cards.reduce((m, c) => Math.max(m, c.lapses), 0);
                const isLeechNote = maxLapses >= deck.leechThreshold;
                return (
                  <tr key={note.id} className="border-t border-ink-700">
                    <td className="max-w-md truncate px-4 py-2 text-ink-100">
                      {frontPreview}
                      {isLeechNote && (
                        <span
                          className="ml-2 rounded bg-red-950 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-red-300"
                          title="Cartão com muitos erros — considere reformulá-lo"
                        >
                          Leech
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-ink-300">{TYPE_LABEL[note.type] ?? note.type}</td>
                    <td className="px-4 py-2 text-ink-300">{note.cards.length}</td>
                    <td className="px-4 py-2 text-ink-300">
                      {primary ? STATE_LABEL[primary.state] ?? primary.state : '—'}
                    </td>
                    <td className="px-4 py-2 text-ink-300">
                      {primary ? formatDisplay(primary.dueDate) : '—'}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {primary && (
                        <Link
                          href={`/study/decks/${deck.id}/cards/${primary.id}/edit`}
                          className="rounded border border-ink-600 px-2 py-1 text-xs text-ink-100 hover:bg-ink-800"
                        >
                          Editar
                        </Link>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
