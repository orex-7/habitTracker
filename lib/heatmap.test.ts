import { describe, it, expect } from 'vitest';
import { valueToIntensity, buildHeatmapWeeks } from './heatmap';
import { lastNMonthsRange } from './dates';

describe('valueToIntensity', () => {
  it('retorna 0 para valor zero ou negativo', () => {
    expect(valueToIntensity(0, 2)).toBe(0);
    expect(valueToIntensity(-1, 2)).toBe(0);
  });

  it('retorna 4 quando atinge ou supera a meta', () => {
    expect(valueToIntensity(2, 2)).toBe(4);
    expect(valueToIntensity(5, 2)).toBe(4);
  });

  it('mapeia proporções intermediárias', () => {
    expect(valueToIntensity(1, 2)).toBe(2); // 0.5
    expect(valueToIntensity(3, 4)).toBe(3); // 0.75
    expect(valueToIntensity(1, 10)).toBe(1); // 0.1
  });
});

describe('buildHeatmapWeeks', () => {
  it('gera colunas de 7 dias cobrindo o range', () => {
    const weeks = buildHeatmapWeeks(lastNMonthsRange(12), {});
    expect(weeks.length).toBeGreaterThan(0);
    for (const week of weeks) {
      expect(week.days.length).toBeLessThanOrEqual(7);
      expect(week.days.length).toBeGreaterThan(0);
    }
  });

  it('aplica valores de log e intensidade', () => {
    const range = {
      start: new Date(Date.UTC(2026, 0, 1)),
      end: new Date(Date.UTC(2026, 0, 7)),
    };
    const weeks = buildHeatmapWeeks(range, { '2026-01-03': 2 }, 2);
    const allDays = weeks.flatMap((w) => w.days);
    const day = allDays.find((d) => d.date === '2026-01-03');
    expect(day?.value).toBe(2);
    expect(day?.intensity).toBe(4);
  });
});
