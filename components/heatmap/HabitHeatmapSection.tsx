'use client';

import { useState } from 'react';
import type { HeatmapWeek } from '@/lib/heatmap';
import { useToday } from '@/lib/useToday';
import { HabitHeatmap } from './HabitHeatmap';
import { LogModal } from './LogModal';

interface HabitHeatmapSectionProps {
  weeks: HeatmapWeek[];
  dailyTarget: number;
  habitId: string;
  habitName: string;
  /** Mapa yyyy-MM-dd -> { value, note } para preencher o modal. */
  logsByDay: Record<string, { value: number; note: string | null }>;
}

export function HabitHeatmapSection({
  weeks,
  dailyTarget,
  habitId,
  habitName,
  logsByDay,
}: HabitHeatmapSectionProps) {
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const today = useToday();

  const selected = selectedDay ? logsByDay[selectedDay] : undefined;

  return (
    <>
      <HabitHeatmap
        weeks={weeks}
        dailyTarget={dailyTarget}
        today={today ?? undefined}
        onDayClick={setSelectedDay}
      />
      <LogModal
        open={selectedDay !== null}
        onClose={() => setSelectedDay(null)}
        habitId={habitId}
        habitName={habitName}
        day={selectedDay ?? ''}
        currentValue={selected?.value ?? 0}
        dailyTarget={dailyTarget}
        currentNote={selected?.note}
      />
    </>
  );
}
