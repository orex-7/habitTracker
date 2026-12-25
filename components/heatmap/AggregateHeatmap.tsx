'use client';

import type { HeatmapWeek } from '@/lib/heatmap';
import { useToday } from '@/lib/useToday';
import { HabitHeatmap } from './HabitHeatmap';

interface AggregateHeatmapProps {
  weeks: HeatmapWeek[];
  dailyTarget: number;
}

/** Heatmap do dashboard com o destaque de "hoje" resolvido no navegador. */
export function AggregateHeatmap({ weeks, dailyTarget }: AggregateHeatmapProps) {
  const today = useToday();
  return <HabitHeatmap weeks={weeks} dailyTarget={dailyTarget} today={today ?? undefined} />;
}
