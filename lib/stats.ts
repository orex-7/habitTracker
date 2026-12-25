import { addUtcDays, eachDayKey, fromDayKey, toDayKey, todayKey, type DateRange, type DayKey } from './dates';
import type { LogValueMap } from './heatmap';

export interface HabitStats {
  /** Dias com registro (value > 0) no período. */
  activeDays: number;
  /** Dias dentro do período. */
  totalDays: number;
  /** Fração 0..1 de dias que bateram a meta. */
  completionRate: number;
  /** Sequência consecutiva atual (em dias), terminando hoje/ontem. */
  currentStreak: number;
  /** Maior sequência consecutiva no período. */
  longestStreak: number;
}

/** Um dia conta como "concluído" quando atinge/excede a meta. */
export function isCompleted(value: number | undefined, target: number): boolean {
  return (value ?? 0) >= target && target > 0;
}

/**
 * Calcula streaks de dias *concluídos* (value >= meta) dentro do range.
 * `currentStreak` é medido a partir de hoje (ou ontem, se hoje ainda não
 * foi registrado), para não zerar o streak de quem ainda não marcou hoje.
 */
export function computeStreaks(
  range: DateRange,
  logs: LogValueMap,
  target: number,
  today: Date = new Date(),
): { currentStreak: number; longestStreak: number } {
  const days = eachDayKey(range);
  let longest = 0;
  let run = 0;
  for (const day of days) {
    if (isCompleted(logs[day], target)) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 0;
    }
  }

  // Streak atual: conta de trás pra frente a partir de hoje (ou ontem, se
  // hoje ainda não foi concluído — não zera por não ter marcado hoje ainda).
  let current = 0;
  const start = range.start;
  // Cursor em meia-noite UTC (mesma base das chaves de dia).
  let cursor = fromDayKey(todayKey(today));
  if (!isCompleted(logs[toDayKey(cursor)], target)) {
    cursor = addUtcDays(cursor, -1);
  }

  while (cursor.getTime() >= start.getTime()) {
    if (!isCompleted(logs[toDayKey(cursor)], target)) break;
    current += 1;
    cursor = addUtcDays(cursor, -1);
  }

  return { currentStreak: current, longestStreak: longest };
}

/** Estatísticas agregadas do hábito no período. */
export function computeStats(
  range: DateRange,
  logs: LogValueMap,
  target: number,
  today: Date = new Date(),
): HabitStats {
  const days = eachDayKey(range);
  const totalDays = days.length;

  let activeDays = 0;
  let completedDays = 0;
  for (const day of days) {
    const v = logs[day];
    if (v !== undefined && v > 0) activeDays += 1;
    if (isCompleted(v, target)) completedDays += 1;
  }

  const { currentStreak, longestStreak } = computeStreaks(range, logs, target, today);

  return {
    activeDays,
    totalDays,
    completionRate: totalDays === 0 ? 0 : completedDays / totalDays,
    currentStreak,
    longestStreak,
  };
}

export interface MonthlyPoint {
  month: string; // ex.: "jan/26"
  completed: number;
  total: number;
  rate: number; // 0..100
}

/** Série mensal de conclusão para o gráfico (Recharts). */
export function buildMonthlySeries(
  range: DateRange,
  logs: LogValueMap,
  target: number,
): MonthlyPoint[] {
  const buckets = new Map<string, { completed: number; total: number; label: string }>();
  const MONTHS = [
    'jan',
    'fev',
    'mar',
    'abr',
    'mai',
    'jun',
    'jul',
    'ago',
    'set',
    'out',
    'nov',
    'dez',
  ];

  for (const key of eachDayKey(range)) {
    const [y, m] = key.split('-').map(Number);
    const id = `${y}-${m}`;
    const label = `${MONTHS[(m ?? 1) - 1]}/${String(y).slice(2)}`;
    const bucket = buckets.get(id) ?? { completed: 0, total: 0, label };
    bucket.total += 1;
    if (isCompleted(logs[key], target)) bucket.completed += 1;
    buckets.set(id, bucket);
  }

  return Array.from(buckets.values()).map((b) => ({
    month: b.label,
    completed: b.completed,
    total: b.total,
    rate: b.total === 0 ? 0 : Math.round((b.completed / b.total) * 100),
  }));
}
