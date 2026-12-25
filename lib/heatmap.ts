import { eachDayKey, toDayKey, weekStart, fromDayKey, addUtcDays, type DateRange, type DayKey } from './dates';

export const INTENSITY_LEVELS = [0, 1, 2, 3, 4] as const;
export type IntensityLevel = (typeof INTENSITY_LEVELS)[number];

/** Classe Tailwind por nível de intensidade. */
export const INTENSITY_CLASS: Record<IntensityLevel, string> = {
  0: 'bg-heat-0',
  1: 'bg-heat-1',
  2: 'bg-heat-2',
  3: 'bg-heat-3',
  4: 'bg-heat-4',
};

/**
 * Converte um valor de log em nível de intensidade (0..4) com base na meta.
 * value <= 0 -> 0; ratio >= 1 -> 4; intermediários arredondam para 1..3.
 */
export function valueToIntensity(value: number, target = 1): IntensityLevel {
  if (value <= 0) return 0;
  if (target <= 0) return 4;
  const ratio = value / target;
  if (ratio >= 1) return 4;
  if (ratio >= 0.75) return 3;
  if (ratio >= 0.5) return 2;
  return 1;
}

/** Dados de um único dia para o heatmap. */
export interface DayCell {
  date: DayKey;
  value: number;
  intensity: IntensityLevel;
  target: number;
}

/** Uma coluna do heatmap equivale a uma semana (7 dias, domingo->sábado). */
export interface HeatmapWeek {
  start: DayKey;
  days: DayCell[];
}

/** Mapa de valores por dia: chave yyyy-MM-dd -> valor do log. */
export type LogValueMap = Record<DayKey, number>;

/** Dia da semana (0=domingo..6=sábado) de uma chave, em UTC (dia de calendário). */
export function weekdayOf(key: DayKey): number {
  return fromDayKey(key).getUTCDay();
}

/**
 * Monta a grade do heatmap (colunas = semanas, linhas = dias da semana)
 * a partir de um range e dos valores de log. Dias fora do range ficam de fora.
 */
export function buildHeatmapWeeks(
  range: DateRange,
  logs: LogValueMap,
  target = 1,
): HeatmapWeek[] {
  const inRange = new Set(eachDayKey(range));
  const weeks: HeatmapWeek[] = [];

  let weekBegin = weekStart(range.start);
  while (weekBegin.getTime() <= range.end.getTime()) {
    const days: DayCell[] = [];
    for (let i = 0; i < 7; i++) {
      const day = addUtcDays(weekBegin, i);
      const key = toDayKey(day);
      if (!inRange.has(key)) continue;
      const value = logs[key] ?? 0;
      days.push({ date: key, value, intensity: valueToIntensity(value, target), target });
    }
    weeks.push({ start: toDayKey(weekBegin), days });
    weekBegin = addUtcDays(weekBegin, 7);
  }

  return weeks;
}
