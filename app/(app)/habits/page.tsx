import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { toDayKey, lastNMonthsRange } from '@/lib/dates';
import { buildHeatmapWeeks, type LogValueMap } from '@/lib/heatmap';
import { aggregateHabits, rankHabits, type HabitForAggregate } from '@/lib/aggregate';
import { AggregateHeatmap } from '@/components/heatmap/AggregateHeatmap';
import { HabitCard } from '@/components/habits/HabitCard';

export const dynamic = 'force-dynamic';

export default async function HabitsPage() {
  const userId = await getCurrentUserId();

  const habits = await prisma.habit.findMany({
    where: { userId },
    orderBy: [{ archivedAt: 'asc' }, { createdAt: 'desc' }],
    include: {
      logs: {
        where: { date: { gte: lastNMonthsRange(12).start, lte: lastNMonthsRange(12).end } },
      },
    },
  });

  const active = habits.filter((h) => h.archivedAt === null);
  const archived = habits.filter((h) => h.archivedAt !== null);

  const range = lastNMonthsRange(12);
  const habitsForAggregate: HabitForAggregate[] = active.map((habit) => {
    const logs: LogValueMap = {};
    for (const log of habit.logs) logs[toDayKey(log.date)] = log.value;
    return { id: habit.id, name: habit.name, dailyTarget: habit.dailyTarget, logs };
  });

  const aggregate = aggregateHabits(range, habitsForAggregate);
  const ranking = rankHabits(range, habitsForAggregate);
  const weeks = buildHeatmapWeeks(range, aggregate.valueMap, Math.max(1, aggregate.habitCount));
  const bestHabit = ranking[0];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Meus hábitos</h1>
        <Link
          href="/habits/new"
          className="rounded bg-heat-3 px-3 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
        >
          Novo hábito
        </Link>
      </div>

      {active.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-600 p-6 text-center text-ink-400">
          Nenhum hábito ativo. Crie o primeiro em “Novo hábito”.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Kpi label="Hábitos ativos" value={String(aggregate.habitCount)} />
            <Kpi
              label="Conclusão média"
              value={`${Math.round(aggregate.averageCompletion * 100)}%`}
              hint="hábitos concluídos por dia"
            />
            <Kpi
              label="Melhor hábito"
              value={bestHabit ? `${Math.round(bestHabit.rate * 100)}%` : '—'}
              hint={bestHabit?.name}
            />
          </div>

          <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
            <h2 className="mb-3 text-sm font-medium text-ink-300">
              Hábitos concluídos por dia (últimos 12 meses)
            </h2>
            <AggregateHeatmap
              weeks={weeks}
              dailyTarget={Math.max(1, aggregate.habitCount)}
            />
          </div>

          <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
            <h2 className="mb-3 text-sm font-medium text-ink-300">Ranking de hábitos</h2>
            <ul className="flex flex-col gap-2">
              {ranking.map((h, i) => (
                <li
                  key={h.id}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-4 shrink-0 text-right text-ink-400">{i + 1}.</span>
                    <Link href={`/habits/${h.id}`} className="truncate hover:underline">
                      {h.name}
                    </Link>
                  </span>
                  <span className="shrink-0 text-ink-400">
                    {Math.round(h.rate * 100)}% · {h.completedDays} dias
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <ul className="flex flex-col gap-3">
            {active.map((habit) => (
              <li key={habit.id}>
                <HabitCard habit={habit} />
              </li>
            ))}
          </ul>
        </>
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-ink-400">
            Arquivados
          </h2>
          <ul className="flex flex-col gap-3">
            {archived.map((habit) => (
              <li key={habit.id}>
                <HabitCard habit={habit} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
      <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink-100">{value}</p>
      {hint && <p className="text-xs text-ink-400">{hint}</p>}
    </div>
  );
}
