import { describe, it, expect } from 'vitest';
import {
  habitCreateSchema,
  habitUpdateSchema,
  logUpsertSchema,
  dayKeySchema,
} from './schemas';

describe('habitCreateSchema', () => {
  it('aplica defaults', () => {
    const parsed = habitCreateSchema.parse({ name: 'Ler' });
    expect(parsed.color).toBe('#239a3b');
    expect(parsed.targetFrequency).toBe('daily');
    expect(parsed.dailyTarget).toBe(1);
  });

  it('rejeita nome vazio', () => {
    expect(habitCreateSchema.safeParse({ name: '   ' }).success).toBe(false);
  });

  it('rejeita cor inválida', () => {
    expect(habitCreateSchema.safeParse({ name: 'Ler', color: 'verde' }).success).toBe(false);
  });

  it('converte dailyTarget string para número', () => {
    const parsed = habitCreateSchema.parse({ name: 'Água', dailyTarget: '8' });
    expect(parsed.dailyTarget).toBe(8);
  });
});

describe('habitUpdateSchema', () => {
  it('aceita atualização parcial', () => {
    const parsed = habitUpdateSchema.parse({ name: 'Novo nome' });
    expect(parsed.name).toBe('Novo nome');
    expect(parsed.archived).toBeUndefined();
  });

  it('aceita archived', () => {
    expect(habitUpdateSchema.parse({ archived: true }).archived).toBe(true);
  });
});

describe('logUpsertSchema', () => {
  it('aceita log válido', () => {
    const parsed = logUpsertSchema.parse({
      habitId: 'h1',
      date: '2026-03-05',
      value: 5,
    });
    expect(parsed.value).toBe(5);
  });

  it('rejeita data fora do formato', () => {
    expect(
      logUpsertSchema.safeParse({ habitId: 'h1', date: '05/03/2026', value: 1 }).success,
    ).toBe(false);
  });

  it('rejeita valor negativo', () => {
    expect(
      logUpsertSchema.safeParse({ habitId: 'h1', date: '2026-03-05', value: -1 }).success,
    ).toBe(false);
  });
});

describe('dayKeySchema', () => {
  it('valida yyyy-MM-dd', () => {
    expect(dayKeySchema.safeParse('2026-01-01').success).toBe(true);
    expect(dayKeySchema.safeParse('2026-1-1').success).toBe(false);
  });
});
