import type { DateRange, DayKey } from './dates';
import { eachDayKey } from './dates';
import type { LogValueMap } from './heatmap';

export interface HabitForAggregate {
  id: string;
  name: string;
  dailyTarget: number;
  logs: LogValueMap; // yyyy-MM-dd -> value
}

export interface AggregateDay {
  date: DayKey;
  /** Nº de hábitos concluídos no dia. */
  completed: number;
  /** Nº de hábitos ativos considerados no dia. */
  total: number;
}

export interface AggregateResult {
  /** Mapa yyyy-MM-dd -> nº de hábitos concluídos (valor do heatmap). */
  valueMap: LogValueMap;
  /** Nº de hábitos ativos (meta do heatmap agregado). */
  habitCount: number;
  days: AggregateDay[];
  /** Média de conclusão por dia no período (0..1). */
  averageCompletion: number;
}

/**
 * Constrói o heatmap agregado: para cada dia, conta quantos hábitos bateram a
 * meta. O "total" por dia é o número total de hábitos considerados.
 */
export function aggregateHabits(
  range: DateRange,
  habits: HabitForAggregate[],
): AggregateResult {
  const habitCount = habits.length;
  const valueMap: LogValueMap = {};
  const days: AggregateDay[] = [];

  let sumRatio = 0;

  for (const day of eachDayKey(range)) {
    let completed = 0;
    for (const habit of habits) {
      const value = habit.logs[day] ?? 0;
      if (habit.dailyTarget > 0 && value >= habit.dailyTarget) completed += 1;
    }
    valueMap[day] = completed;
    days.push({ date: day, completed, total: habitCount });
    sumRatio += habitCount === 0 ? 0 : completed / habitCount;
  }

  return {
    valueMap,
    habitCount,
    days,
    averageCompletion: days.length === 0 ? 0 : sumRatio / days.length,
  };
}

export interface HabitRank {
  id: string;
  name: string;
  completedDays: number;
  rate: number; // 0..1
}

/** Ranking de hábitos por dias concluídos no período. */
export function rankHabits(
  range: DateRange,
  habits: HabitForAggregate[],
): HabitRank[] {
  const days = eachDayKey(range);
  const total = days.length || 1;

  return habits
    .map((habit) => {
      let completedDays = 0;
      for (const day of days) {
        const value = habit.logs[day] ?? 0;
        if (habit.dailyTarget > 0 && value >= habit.dailyTarget) completedDays += 1;
      }
      return {
        id: habit.id,
        name: habit.name,
        completedDays,
        rate: completedDays / total,
      };
    })
    .sort((a, b) => b.completedDays - a.completedDays);
}
