import { addUtcDays, fromDayKey, toDayKey, type DayKey } from '@/lib/dates';
import type { Rating } from '@/lib/srs';

/** Um dia da previsão: quantos cards de review/learning vencem naquele dia. */
export interface ForecastPoint {
  day: DayKey;
  review: number;
  learning: number;
}

/** Entrada mínima para a previsão (só o necessário). */
export interface ForecastCard {
  state: string;
  dueDate: Date;
}

/**
 * Distribui os cards pelos próximos `horizonDays` dias (a partir de hoje,
 * inclusive) contando por `dueDate`. Cards vencidos (dueDate < hoje) são
 * agrupados no primeiro dia (hoje). Learning é contado à parte.
 *
 * Função pura: não acessa banco.
 */
export function buildForecast(
  cards: ForecastCard[],
  todayKey: DayKey,
  horizonDays = 30,
): ForecastPoint[] {
  const start = fromDayKey(todayKey);
  const points: ForecastPoint[] = [];
  const index = new Map<DayKey, number>();

  for (let i = 0; i < horizonDays; i++) {
    const key = toDayKey(addUtcDays(start, i));
    index.set(key, points.length);
    points.push({ day: key, review: 0, learning: 0 });
  }

  for (const card of cards) {
    let key = toDayKey(card.dueDate);
    // Vencidos antes de hoje contam como "vence hoje".
    if (card.dueDate.getTime() < start.getTime()) key = todayKey;
    const at = index.get(key);
    if (at === undefined) continue; // fora do horizonte
    if (card.state === 'learning') points[at]!.learning += 1;
    else if (card.state === 'review' || card.state === 'new') points[at]!.review += 1;
  }

  return points;
}

/** Log mínimo para o cálculo de retenção. */
export interface RetentionLog {
  rating: string;
  prevState: string;
}

export interface Retention {
  /** (good + easy) / total sobre revisões reais (prevState='review'). */
  overall: number;
  byRating: Record<Rating, number>;
  total: number;
}

const RATINGS: Rating[] = ['again', 'hard', 'good', 'easy'];

/**
 * Retenção sobre revisões reais (prevState='review'), opcionalmente a partir de
 * `sinceKey` (inclusive). Logs de learning/new não entram. Função pura.
 */
export function computeRetention(logs: RetentionLog[], sinceKey?: DayKey): Retention {
  const since = sinceKey ? fromDayKey(sinceKey).getTime() : null;
  const byRating: Record<Rating, number> = { again: 0, hard: 0, good: 0, easy: 0 };
  let total = 0;
  let passed = 0;

  for (const log of logs as (RetentionLog & { day?: Date })[]) {
    if (log.prevState !== 'review') continue;
    if (since !== null) {
      const t = log.day ? log.day.getTime() : null;
      if (t === null || t < since) continue;
    }
    if (!RATINGS.includes(log.rating as Rating)) continue;
    byRating[log.rating as Rating] += 1;
    total += 1;
    if (log.rating === 'good' || log.rating === 'easy') passed += 1;
  }

  return { overall: total === 0 ? 0 : passed / total, byRating, total };
}
