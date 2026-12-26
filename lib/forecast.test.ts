import { describe, it, expect } from 'vitest';
import { buildForecast, computeRetention, type ForecastCard, type RetentionLog } from '@/lib/forecast';
import { fromDayKey, toDayKey, addUtcDays } from '@/lib/dates';

const TODAY = '2026-03-10';

function card(state: string, dayKey: string): ForecastCard {
  return { state, dueDate: fromDayKey(dayKey) };
}

describe('buildForecast', () => {
  it('distribui cards review/new por dueDate nos próximos N dias', () => {
    const points = buildForecast(
      [card('review', TODAY), card('review', '2026-03-12'), card('new', '2026-03-14')],
      TODAY,
      30,
    );

    expect(points).toHaveLength(30);
    expect(points[0]!.day).toBe(TODAY);
    expect(points[0]!.review).toBe(1);
    expect(points[2]!.review).toBe(1); // 2026-03-12
    expect(points[4]!.review).toBe(1); // 2026-03-14 (new conta como review)
    expect(points[1]!.review).toBe(0);
  });

  it('conta learning separadamente de review', () => {
    const points = buildForecast(
      [card('learning', TODAY), card('review', TODAY)],
      TODAY,
      7,
    );
    expect(points[0]!.learning).toBe(1);
    expect(points[0]!.review).toBe(1);
  });

  it('agrupa vencidos (dueDate < hoje) no primeiro dia', () => {
    const points = buildForecast([card('review', '2026-03-01')], TODAY, 5);
    expect(points[0]!.day).toBe(TODAY);
    expect(points[0]!.review).toBe(1);
    const total = points.reduce((n, p) => n + p.review, 0);
    expect(total).toBe(1);
  });

  it('ignora cards fora do horizonte', () => {
    const far = toDayKey(addUtcDays(fromDayKey(TODAY), 40));
    const points = buildForecast([card('review', far)], TODAY, 30);
    expect(points.every((p) => p.review === 0)).toBe(true);
  });

  it('produz dias consecutivos a partir de hoje', () => {
    const points = buildForecast([], TODAY, 3);
    expect(points.map((p) => p.day)).toEqual([
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
    ]);
  });
});

describe('computeRetention', () => {
  it('trata logs vazios (retenção 0, total 0)', () => {
    const res = computeRetention([]);
    expect(res.total).toBe(0);
    expect(res.overall).toBe(0);
    expect(res.byRating).toEqual({ again: 0, hard: 0, good: 0, easy: 0 });
  });

  it('só conta revisões reais (prevState="review")', () => {
    const logs: RetentionLog[] = [
      { rating: 'good', prevState: 'review' },
      { rating: 'again', prevState: 'review' },
      { rating: 'easy', prevState: 'new' }, // ignorado
      { rating: 'good', prevState: 'learning' }, // ignorado
    ];
    const res = computeRetention(logs);
    expect(res.total).toBe(2);
    expect(res.byRating.good).toBe(1);
    expect(res.byRating.again).toBe(1);
    expect(res.byRating.easy).toBe(0);
  });

  it('retenção = (good + easy) / total', () => {
    const logs: RetentionLog[] = [
      { rating: 'good', prevState: 'review' },
      { rating: 'easy', prevState: 'review' },
      { rating: 'hard', prevState: 'review' },
      { rating: 'again', prevState: 'review' },
    ];
    const res = computeRetention(logs);
    expect(res.total).toBe(4);
    expect(res.overall).toBeCloseTo(0.5);
  });

  it('filtra por sinceKey quando os logs têm day', () => {
    const logs = [
      { rating: 'good', prevState: 'review', day: fromDayKey('2026-03-01') },
      { rating: 'again', prevState: 'review', day: fromDayKey('2026-03-05') },
    ];
    const res = computeRetention(logs, '2026-03-05');
    expect(res.total).toBe(1);
    expect(res.byRating.good).toBe(0);
    expect(res.byRating.again).toBe(1);
  });

  it('ignora ratings inválidos', () => {
    const logs: RetentionLog[] = [
      { rating: 'bogus', prevState: 'review' },
      { rating: 'good', prevState: 'review' },
    ];
    const res = computeRetention(logs);
    expect(res.total).toBe(1);
    expect(res.byRating.good).toBe(1);
  });
});
