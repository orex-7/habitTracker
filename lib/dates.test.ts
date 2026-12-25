import { describe, it, expect } from 'vitest';
import { toDayKey, localDayToDate, fromDayKey, todayKey, localDayKey } from './dates';

describe('toDayKey', () => {
  it('formata uma Date de calendário (UTC) como yyyy-MM-dd', () => {
    expect(toDayKey(new Date(Date.UTC(2026, 2, 5)))).toBe('2026-03-05');
  });

  it('é estável independentemente do fuso do processo', () => {
    // Um instante em UTC midnight deve virar o mesmo dia em qualquer fuso.
    expect(toDayKey(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01');
  });
});

describe('localDayToDate / fromDayKey', () => {
  it('retorna meia-noite UTC', () => {
    const d = localDayToDate('2026-03-05');
    expect(d.toISOString()).toBe('2026-03-05T00:00:00.000Z');
  });

  it('faz round-trip chave -> Date -> chave', () => {
    expect(toDayKey(fromDayKey('2025-12-31'))).toBe('2025-12-31');
    expect(toDayKey(localDayToDate('2026-06-15'))).toBe('2026-06-15');
  });
});

describe('todayKey / localDayKey', () => {
  it('todayKey lê componentes UTC (base de calendário estável)', () => {
    expect(todayKey(new Date('2026-01-01T00:00:00.000Z'))).toBe('2026-01-01');
    // 23:30 UTC ainda é o dia UTC 2 em horários negativos, mas a leitura é UTC.
    const utcEvening = new Date('2026-01-02T23:30:00.000Z');
    expect(todayKey(utcEvening)).toBe('2026-01-02');
  });

  it('localDayKey reflete o dia local do navegador', () => {
    // 23:30 local ainda é o dia local, mesmo que em UTC já seja o dia seguinte.
    const localEvening = new Date(2026, 0, 1, 23, 30);
    expect(localDayKey(localEvening)).toBe('2026-01-01');
  });
});
