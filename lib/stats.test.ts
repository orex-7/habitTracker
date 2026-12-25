import { describe, it, expect } from 'vitest';
import { computeStats, computeStreaks, isCompleted, buildMonthlySeries } from './stats';
import type { LogValueMap } from './heatmap';

const range = { start: new Date(Date.UTC(2026, 0, 1)), end: new Date(Date.UTC(2026, 0, 10)) };
const today = new Date(Date.UTC(2026, 0, 10));

describe('isCompleted', () => {
  it('verdadeiro quando atinge ou passa a meta', () => {
    expect(isCompleted(3, 3)).toBe(true);
    expect(isCompleted(4, 3)).toBe(true);
    expect(isCompleted(2, 3)).toBe(false);
    expect(isCompleted(undefined, 3)).toBe(false);
  });

  it('meta <= 0 nunca conclui', () => {
    expect(isCompleted(1, 0)).toBe(false);
  });
});

describe('computeStats', () => {
  it('conta dias ativos e taxa de conclusão', () => {
    const logs: LogValueMap = {
      '2026-01-01': 3,
      '2026-01-02': 1, // registrado mas abaixo da meta
      '2026-01-03': 3,
    };
    const stats = computeStats(range, logs, 3, today);
    expect(stats.totalDays).toBe(10);
    expect(stats.activeDays).toBe(3);
    expect(stats.completionRate).toBeCloseTo(2 / 10);
  });
});

describe('computeStreaks', () => {
  it('calcula streak atual terminando hoje', () => {
    const logs: LogValueMap = {
      '2026-01-08': 1,
      '2026-01-09': 1,
      '2026-01-10': 1,
    };
    const { currentStreak } = computeStreaks(range, logs, 1, today);
    expect(currentStreak).toBe(3);
  });

  it('não zera streak quando hoje ainda não foi marcado', () => {
    const logs: LogValueMap = { '2026-01-08': 1, '2026-01-09': 1 };
    const { currentStreak } = computeStreaks(range, logs, 1, today);
    expect(currentStreak).toBe(2);
  });

  it('encontra a maior sequência histórica', () => {
    const logs: LogValueMap = {
      '2026-01-01': 1,
      '2026-01-02': 1,
      '2026-01-03': 1,
      '2026-01-04': 1,
      '2026-01-07': 1,
      '2026-01-08': 1,
      '2026-01-09': 1,
      '2026-01-10': 1,
    };
    const { longestStreak, currentStreak } = computeStreaks(range, logs, 1, today);
    expect(longestStreak).toBe(4);
    expect(currentStreak).toBe(4);
  });
});

describe('buildMonthlySeries', () => {
  it('agrega por mês com taxa', () => {
    const series = buildMonthlySeries(
      { start: new Date(Date.UTC(2026, 0, 1)), end: new Date(Date.UTC(2026, 1, 28)) },
      { '2026-01-01': 1, '2026-02-01': 1 },
      1,
    );
    expect(series).toHaveLength(2);
    expect(series[0]?.month).toBe('jan/26');
    expect(series[0]?.total).toBe(31);
    expect(series[0]?.completed).toBe(1);
  });
});
