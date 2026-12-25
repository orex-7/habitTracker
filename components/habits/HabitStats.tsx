'use client';

import dynamic from 'next/dynamic';
import type { HabitStats as HabitStatsData, MonthlyPoint } from '@/lib/stats';

// Recharts é grande: carrega sob demanda (client-side) para reduzir o bundle
// inicial da página do hábito.
const Chart = dynamic(() => import('./MonthlyChart').then((m) => m.MonthlyChart), {
  ssr: false,
  loading: () => (
    <div className="flex h-56 items-center justify-center text-sm text-ink-400">
      Carregando gráfico…
    </div>
  ),
});

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
      <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink-100">{value}</p>
      {hint && <p className="text-xs text-ink-400">{hint}</p>}
    </div>
  );
}

interface HabitStatsProps {
  stats: HabitStatsData;
  monthly: MonthlyPoint[];
  color: string;
}

export function HabitStats({ stats, monthly, color }: HabitStatsProps) {
  const ratePercent = Math.round(stats.completionRate * 100);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi
          label="Streak atual"
          value={`${stats.currentStreak}d`}
          hint={stats.currentStreak === 1 ? 'dia seguido' : 'dias seguidos'}
        />
        <Kpi label="Maior streak" value={`${stats.longestStreak}d`} hint="no período" />
        <Kpi label="Taxa de conclusão" value={`${ratePercent}%`} hint="dias que bateram a meta" />
        <Kpi label="Dias ativos" value={String(stats.activeDays)} hint={`de ${stats.totalDays} dias`} />
      </div>

      <div className="rounded-lg border border-ink-700 bg-ink-850 p-4">
        <h3 className="mb-3 text-sm font-medium text-ink-300">Conclusão por mês</h3>
        <Chart monthly={monthly} color={color} />
      </div>
    </div>
  );
}
