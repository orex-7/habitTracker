import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { toDayKey, lastNMonthsRange } from '@/lib/dates';
import { buildHeatmapWeeks, type LogValueMap } from '@/lib/heatmap';
import { aggregateHabits, rankHabits, type HabitForAggregate } from '@/lib/aggregate';
import { AggregateHeatmap } from '@/components/heatmap/AggregateHeatmap';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const userId = await getCurrentUserId();
  const range = lastNMonthsRange(12);

  const habits = await prisma.habit.findMany({
    where: { userId, archivedAt: null },
    orderBy: { createdAt: 'asc' },
    include: {
      logs: {
        where: { date: { gte: range.start, lte: range.end } },
      },
    },
  });

  const habitsForAggregate: HabitForAggregate[] = habits.map((habit) => {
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
      <h1 className="text-xl font-semibold">Dashboard</h1>

      {habits.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-600 p-6 text-center text-ink-400">
          Nenhum hábito ativo ainda. Crie hábitos em{' '}
          <Link href="/habits" className="underline">
            Meus hábitos
          </Link>
          .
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
                <li key={h.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="w-4 text-right text-ink-400">{i + 1}.</span>
                    <Link href={`/habits/${h.id}`} className="hover:underline">
                      {h.name}
                    </Link>
                  </span>
                  <span className="text-ink-400">
                    {Math.round(h.rate * 100)}% · {h.completedDays} dias
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </>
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
