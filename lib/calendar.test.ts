import { describe, it, expect } from 'vitest';
import {
  expandOccurrences,
  occurrencesByDay,
  buildMonthGrid,
  buildWeekGrid,
  weekDateRange,
  weekLabel,
  weekStartKey,
  shiftWeekKey,
  monthLabel,
  shiftMonthKey,
  monthDateRange,
  summarizeStudy,
  type EventInput,
} from './calendar';

const base: Omit<EventInput, 'id' | 'startDate' | 'frequency'> = {
  title: 'Evento',
  description: null,
  color: '#1c7ed6',
  startMinutes: null,
  endMinutes: null,
  repeatUntil: null,
  kind: 'event',
  deckId: null,
  doneAt: null,
};

function ev(partial: Partial<EventInput> & Pick<EventInput, 'id' | 'startDate' | 'frequency'>): EventInput {
  return { ...base, ...partial };
}

describe('expandOccurrences', () => {
  const range = { start: '2026-03-01', end: '2026-03-31' };

  it('none: inclui se startDate ∈ range, senão omite', () => {
    const inRange = ev({ id: 'a', startDate: '2026-03-10', frequency: 'none' });
    const outRange = ev({ id: 'b', startDate: '2026-02-10', frequency: 'none' });
    const occs = expandOccurrences([inRange, outRange], range);
    expect(occs.map((o) => o.eventId)).toEqual(['a']);
    expect(occs[0]?.date).toBe('2026-03-10');
  });

  it('daily: expande de startDate até repeatUntil, limitado ao range', () => {
    const e = ev({
      id: 'd',
      startDate: '2026-03-28',
      frequency: 'daily',
      repeatUntil: '2026-04-05',
    });
    const occs = expandOccurrences([e], range);
    expect(occs.map((o) => o.date)).toEqual(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-31']);
  });

  it('daily: começa no início do range quando startDate é anterior', () => {
    const e = ev({ id: 'd', startDate: '2026-02-01', frequency: 'daily' });
    const occs = expandOccurrences([e], range);
    expect(occs).toHaveLength(31);
    expect(occs[0]?.date).toBe('2026-03-01');
    expect(occs[30]?.date).toBe('2026-03-31');
  });

  it('weekly: mesmo dia da semana, passa a semana', () => {
    // 2026-01-05 é segunda-feira.
    const e = ev({ id: 'w', startDate: '2026-01-05', frequency: 'weekly' });
    const occs = expandOccurrences([e], range);
    // Segundas de março/2026: 2, 9, 16, 23, 30.
    expect(occs.map((o) => o.date)).toEqual([
      '2026-03-02',
      '2026-03-09',
      '2026-03-16',
      '2026-03-23',
      '2026-03-30',
    ]);
  });

  it('monthly: ancora no dia e pula meses sem o dia (31 → fevereiro/abril)', () => {
    const e = ev({ id: 'm', startDate: '2026-01-31', frequency: 'monthly' });
    // Fevereiro (28) e abril (30) não têm dia 31 → omitidos; março tem.
    const occs = expandOccurrences([e], { start: '2026-02-01', end: '2026-05-31' });
    expect(occs.map((o) => o.date)).toEqual(['2026-03-31', '2026-05-31']);
  });

  it('monthly: respeita repeatUntil', () => {
    const e = ev({
      id: 'm',
      startDate: '2026-01-15',
      frequency: 'monthly',
      repeatUntil: '2026-03-15',
    });
    const occs = expandOccurrences([e], { start: '2026-01-01', end: '2026-12-31' });
    expect(occs.map((o) => o.date)).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
  });

  it('ordena ocorrências do dia por startMinutes (dia inteiro por último)', () => {
    const a = ev({ id: 'a', startDate: '2026-03-10', frequency: 'none', startMinutes: 600 });
    const b = ev({ id: 'b', startDate: '2026-03-10', frequency: 'none', startMinutes: null });
    const c = ev({ id: 'c', startDate: '2026-03-10', frequency: 'none', startMinutes: 60 });
    const occs = expandOccurrences([a, b, c], range);
    expect(occs.map((o) => o.eventId)).toEqual(['c', 'a', 'b']);
  });

  it('propaga kind, deckId e doneAt na expansão', () => {
    const e = ev({
      id: 's',
      startDate: '2026-03-10',
      frequency: 'none',
      kind: 'study',
      deckId: 'd1',
      doneAt: '2026-03-10',
    });
    const occs = expandOccurrences([e], range);
    expect(occs[0]).toMatchObject({ kind: 'study', deckId: 'd1', doneAt: '2026-03-10' });
  });
});

describe('occurrencesByDay', () => {
  it('agrupa por DayKey', () => {
    const e = ev({ id: 'a', startDate: '2026-03-10', frequency: 'daily', repeatUntil: '2026-03-12' });
    const occs = expandOccurrences([e], { start: '2026-03-01', end: '2026-03-31' });
    const grouped = occurrencesByDay(occs);
    expect(Object.keys(grouped).sort()).toEqual(['2026-03-10', '2026-03-11', '2026-03-12']);
    expect(grouped['2026-03-10']).toHaveLength(1);
  });
});

describe('buildMonthGrid', () => {
  it('mês começando no domingo tem 5 semanas e marca inMonth', () => {
    // 2026-03-01 é domingo → 31 dias → 5 semanas exatas.
    const grid = buildMonthGrid('2026-03');
    expect(grid).toHaveLength(5);
    expect(grid[0]?.[0]?.date).toBe('2026-03-01');
    expect(grid[4]?.[6]?.date).toBe('2026-04-04');
    expect(grid[0]?.[0]?.inMonth).toBe(true);
    expect(grid[4]?.[6]?.inMonth).toBe(false);
  });

  it('mês começando no sábado começa com 6 dias fora do mês', () => {
    // 2026-08-01 é sábado.
    const grid = buildMonthGrid('2026-08');
    const firstWeek = grid[0]!;
    expect(firstWeek[6]?.date).toBe('2026-08-01');
    expect(firstWeek.slice(0, 6).every((d) => !d.inMonth)).toBe(true);
  });

  it('cada semana tem 7 dias e cobre todo o mês', () => {
    const grid = buildMonthGrid('2026-02'); // 28 dias
    expect(grid.every((w) => w.length === 7)).toBe(true);
    const inMonth = grid.flat().filter((d) => d.inMonth);
    expect(inMonth).toHaveLength(28);
  });
});

describe('monthLabel / shiftMonthKey / monthDateRange', () => {
  it('monthLabel em pt-BR', () => {
    expect(monthLabel('2026-12')).toBe('dezembro de 2026');
    expect(monthLabel('2026-03')).toBe('março de 2026');
  });

  it('shiftMonthKey normaliza virada de ano', () => {
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12');
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01');
    expect(shiftMonthKey('2026-06', 0)).toBe('2026-06');
  });

  it('monthDateRange retorna primeira e última DayKey', () => {
    expect(monthDateRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthDateRange('2026-01')).toEqual({ start: '2026-01-01', end: '2026-01-31' });
  });
});

describe('semana (weekStartKey / buildWeekGrid / weekDateRange / shiftWeekKey / weekLabel)', () => {
  it('weekStartKey retorna o domingo da semana', () => {
    // 2026-03-10 é terça → domingo 2026-03-08.
    expect(weekStartKey('2026-03-10')).toBe('2026-03-08');
    // 2026-03-08 (domingo) permanece ele mesmo.
    expect(weekStartKey('2026-03-08')).toBe('2026-03-08');
  });

  it('buildWeekGrid gera 7 dias dom→sáb', () => {
    const grid = buildWeekGrid('2026-03-10');
    expect(grid).toHaveLength(7);
    expect(grid[0]?.date).toBe('2026-03-08');
    expect(grid[6]?.date).toBe('2026-03-14');
    expect(grid.every((d) => d.inMonth)).toBe(true);
  });

  it('weekDateRange retorna domingo e sábado', () => {
    expect(weekDateRange('2026-03-10')).toEqual({ start: '2026-03-08', end: '2026-03-14' });
  });

  it('shiftWeekKey soma/subtrai semanas', () => {
    expect(shiftWeekKey('2026-03-10', 1)).toBe('2026-03-17');
    expect(shiftWeekKey('2026-03-10', -1)).toBe('2026-03-03');
  });

  it('weekLabel formata o intervalo, incluindo troca de mês', () => {
    expect(weekLabel('2026-03-10')).toBe('8 – 14 de mar. de 2026');
    // 2026-03-31 é terça → semana 29/03–04/04 (mar→abr).
    expect(weekLabel('2026-03-31')).toBe('29 de mar. – 4 de abr. de 2026');
  });

  it('expande uma ocorrência semanal dentro do range da semana', () => {
    // 2026-03-02 é segunda; a semana 08/03–14/03 contém a ocorrência 2026-03-09.
    const e = ev({ id: 'w', startDate: '2026-03-02', frequency: 'weekly' });
    expect(expandOccurrences([e], weekDateRange('2026-03-10')).map((o) => o.date)).toEqual([
      '2026-03-09',
    ]);
    // A semana 02/03–08/03 contém a ocorrência 2026-03-02.
    expect(expandOccurrences([e], weekDateRange('2026-03-02')).map((o) => o.date)).toEqual([
      '2026-03-02',
    ]);
  });
});

describe('summarizeStudy', () => {
  const range = { start: '2026-03-08', end: '2026-03-14' };

  it('soma apenas blocos de estudo, separando planejado de concluído', () => {
    const study = ev({
      id: 's1',
      startDate: '2026-03-10',
      frequency: 'none',
      kind: 'study',
      startMinutes: 480,
      endMinutes: 540, // 60min
      doneAt: '2026-03-10',
    });
    const pending = ev({
      id: 's2',
      startDate: '2026-03-11',
      frequency: 'none',
      kind: 'study',
      startMinutes: 19 * 60,
      endMinutes: 20 * 60 + 30, // 90min
    });
    const free = ev({ id: 'e1', startDate: '2026-03-12', frequency: 'none', startMinutes: 600 });
    const occs = expandOccurrences([study, pending, free], range);
    expect(summarizeStudy(occs, range)).toEqual({
      plannedMinutes: 150,
      doneMinutes: 60,
      plannedBlocks: 2,
      doneBlocks: 1,
    });
  });

  it('ignora ocorrências fora do range', () => {
    const e = ev({
      id: 's',
      startDate: '2026-03-01',
      frequency: 'none',
      kind: 'study',
      startMinutes: 480,
      endMinutes: 540,
    });
    const occs = expandOccurrences([e], { start: '2026-03-01', end: '2026-03-31' });
    expect(summarizeStudy(occs, range)).toEqual({
      plannedMinutes: 0,
      doneMinutes: 0,
      plannedBlocks: 0,
      doneBlocks: 0,
    });
  });
});
