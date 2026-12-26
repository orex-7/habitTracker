import Link from 'next/link';
import { getCurrentUserId } from '@/lib/auth';
import { todayKey } from '@/lib/dates';
import { getDeckSummaries, getStudyOverview, getForecast } from '@/lib/decks';
import { DeckCard } from '@/components/study/DeckCard';
import { ForecastBars } from '@/components/study/ForecastBars';

export const dynamic = 'force-dynamic';

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
      <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink-100">{value}</p>
      {hint && <p className="text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

export default async function StudyPage() {
  const userId = await getCurrentUserId();
  const day = todayKey();

  const [overview, decks, forecast] = await Promise.all([
    getStudyOverview(userId, day),
    getDeckSummaries(userId, day),
    getForecast(userId, day),
  ]);

  const active = decks.filter((d) => d.archivedAt === null);
  const archived = decks.filter((d) => d.archivedAt !== null);

  const retentionPct = Math.round(overview.retention.overall * 100);
  const retentionHint =
    overview.retention.total === 0
      ? 'sem revisões ainda'
      : overview.retention.total < 20
        ? `amostra pequena* (${overview.retention.total})`
        : `${overview.retention.total} revisões`;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Estudo</h1>
        <div className="flex gap-2">
          <Link
            href="/study/decks/new"
            className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"
          >
            Novo deck
          </Link>
          <Link
            href="/study/review"
            className="rounded bg-heat-3 px-3 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
          >
            Estudar
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi label="Vencidos hoje" value={String(overview.dueToday)} hint="para revisar" />
        <Kpi label="Novos" value={String(overview.counts.new)} />
        <Kpi label="Próximos 7 dias" value={String(overview.dueNext7Days)} hint="vencimentos" />
        <Kpi
          label="Retenção"
          value={overview.retention.total === 0 ? '—' : `${retentionPct}%`}
          hint={retentionHint}
        />
      </div>

      <section className="rounded-lg border border-ink-700 bg-ink-850 p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium uppercase tracking-wide text-ink-400">
            Previsão (30 dias)
          </h2>
          <span className="flex items-center gap-3 text-xs text-ink-400">
            <span className="flex items-center gap-1">
              <span aria-hidden className="inline-block h-2 w-2 bg-heat-4" /> revisões
            </span>
            <span className="flex items-center gap-1">
              <span aria-hidden className="inline-block h-2 w-2 bg-heat-2" /> aprendizado
            </span>
          </span>
        </div>
        <div className="mt-3">
          <ForecastBars points={forecast} />
        </div>
      </section>

      {active.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-600 p-6 text-center text-ink-400">
          Nenhum deck ainda. Crie o primeiro em “Novo deck”.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {active.map((deck) => (
            <li key={deck.id}>
              <DeckCard deck={deck} />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-ink-400">
            Arquivados
          </h2>
          <ul className="flex flex-col gap-3">
            {archived.map((deck) => (
              <li key={deck.id}>
                <DeckCard deck={deck} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
