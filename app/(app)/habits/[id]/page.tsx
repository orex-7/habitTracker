import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { toDayKey, lastNMonthsRange } from '@/lib/dates';
import { buildHeatmapWeeks, type LogValueMap } from '@/lib/heatmap';
import { computeStats, buildMonthlySeries } from '@/lib/stats';
import { HabitHeatmapSection } from '@/components/heatmap/HabitHeatmapSection';
import { TodayRegistration } from '@/components/heatmap/TodayRegistration';
import { HabitStats } from '@/components/habits/HabitStats';

export const dynamic = 'force-dynamic';

export default async function HabitDetailPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  const habit = await prisma.habit.findFirst({ where: { id: params.id, userId } });

  if (!habit) notFound();

  const range = lastNMonthsRange(12);

  const logs = await prisma.habitLog.findMany({
    where: {
      habitId: habit.id,
      date: { gte: range.start, lte: range.end },
    },
    orderBy: { date: 'asc' },
  });

  const logsByDay: Record<string, { value: number; note: string | null }> = {};
  const valueMap: LogValueMap = {};
  for (const log of logs) {
    const key = toDayKey(log.date);
    logsByDay[key] = { value: log.value, note: log.note };
    valueMap[key] = log.value;
  }

  const weeks = buildHeatmapWeeks(range, valueMap, habit.dailyTarget);
  const stats = computeStats(range, valueMap, habit.dailyTarget);
  const monthly = buildMonthlySeries(range, valueMap, habit.dailyTarget);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link href="/habits" className="shrink-0 text-sm text-ink-400 hover:text-ink-100">
          ← Hábitos
        </Link>
        <h1 className="flex min-w-0 flex-wrap items-center gap-2 text-xl font-semibold">
          <span aria-hidden>{habit.icon ?? '●'}</span>
          <span className="break-words">{habit.name}</span>
        </h1>
      </div>

      <TodayRegistration
        habitId={habit.id}
        habitName={habit.name}
        dailyTarget={habit.dailyTarget}
        logsByDay={logsByDay}
      />

      <HabitStats stats={stats} monthly={monthly} color={habit.color} />

      <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
        <h2 className="mb-3 text-sm font-medium text-ink-300">Últimos 12 meses</h2>
        <HabitHeatmapSection
          weeks={weeks}
          dailyTarget={habit.dailyTarget}
          habitId={habit.id}
          habitName={habit.name}
          logsByDay={logsByDay}
        />
      </div>
    </div>
  );
}
