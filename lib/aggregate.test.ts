import { describe, it, expect } from 'vitest';
import { aggregateHabits, rankHabits, type HabitForAggregate } from './aggregate';

const range = { start: new Date(Date.UTC(2026, 0, 1)), end: new Date(Date.UTC(2026, 0, 3)) };

const habits: HabitForAggregate[] = [
  {
    id: 'a',
    name: 'Ler',
    dailyTarget: 1,
    logs: { '2026-01-01': 1, '2026-01-02': 1, '2026-01-03': 1 },
  },
  {
    id: 'b',
    name: 'Água',
    dailyTarget: 2,
    logs: { '2026-01-01': 2, '2026-01-02': 1 },
  },
];

describe('aggregateHabits', () => {
  it('conta hábitos concluídos por dia', () => {
    const res = aggregateHabits(range, habits);
    expect(res.habitCount).toBe(2);
    expect(res.valueMap['2026-01-01']).toBe(2); // ambos bateram a meta
    expect(res.valueMap['2026-01-02']).toBe(1); // só "Ler"
    expect(res.valueMap['2026-01-03']).toBe(1); // só "Ler"
  });

  it('calcula média de conclusão', () => {
    const res = aggregateHabits(range, habits);
    // dias: 2/2, 1/2, 1/2 => média 0.666
    expect(res.averageCompletion).toBeCloseTo((1 + 0.5 + 0.5) / 3);
  });

  it('lida com lista vazia', () => {
    const res = aggregateHabits(range, []);
    expect(res.habitCount).toBe(0);
    expect(res.averageCompletion).toBe(0);
    expect(res.valueMap['2026-01-01']).toBe(0);
  });
});

describe('rankHabits', () => {
  it('ordena por dias concluídos', () => {
    const ranked = rankHabits(range, habits);
    expect(ranked[0]?.name).toBe('Ler'); // 3 dias
    expect(ranked[1]?.name).toBe('Água'); // 1 dia
    expect(ranked[0]?.completedDays).toBe(3);
  });
});
