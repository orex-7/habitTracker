import { addUtcDays, fromDayKey, toDayKey, weekStart, type DayKey } from './dates';

/** Frequências de recorrência suportadas (mantidas em sincronia com Zod/schema). */
export type EventFrequency = 'none' | 'daily' | 'weekly' | 'monthly';

/** Tipo de um evento: livre ("event") ou bloco de estudo ("study"). */
export type EventKind = 'event' | 'study';

/** Uma ocorrência concreta de evento, pronta para renderização. */
export interface Occurrence {
  eventId: string;
  date: DayKey; // yyyy-MM-dd (UTC)
  title: string;
  color: string;
  startMinutes: number | null;
  endMinutes: number | null;
  description: string | null;
  kind: EventKind;
  deckId: string | null;
  /** yyyy-MM-dd quando o bloco foi concluído; null = pendente. */
  doneAt: DayKey | null;
}

/** Entrada mínima para expansão (desacoplada do Prisma). */
export interface EventInput {
  id: string;
  title: string;
  description: string | null;
  color: string;
  startDate: DayKey;
  startMinutes: number | null;
  endMinutes: number | null;
  frequency: EventFrequency;
  repeatUntil: DayKey | null;
  kind: EventKind;
  deckId: string | null;
  doneAt: DayKey | null;
}

export interface DayRange {
  start: DayKey;
  end: DayKey;
}

/** Compara duas DayKeys (yyyy-MM-dd) lexicograficamente (equivale ao valor). */
function clampKey(key: DayKey, range: DayRange): DayKey {
  if (key < range.start) return range.start;
  if (key > range.end) return range.end;
  return key;
}

/**
 * Expande os eventos que têm ocorrência no range [start, end] (DayKeys
 * inclusivos). Apenas `none` é um evento único; recorrentes expandem a regra
 * ancorada na série. Nunca materializa ocorrências fora do range.
 */
export function expandOccurrences(events: EventInput[], range: DayRange): Occurrence[] {
  const occurrences: Occurrence[] = [];

  const push = (event: EventInput, date: DayKey) => {
    occurrences.push({
      eventId: event.id,
      date,
      title: event.title,
      color: event.color,
      startMinutes: event.startMinutes,
      endMinutes: event.endMinutes,
      description: event.description,
      kind: event.kind,
      deckId: event.deckId,
      doneAt: event.doneAt,
    });
  };

  for (const event of events) {
    const start = fromDayKey(event.startDate);
    const until = event.repeatUntil ? fromDayKey(event.repeatUntil) : null;
    const rangeStart = fromDayKey(range.start);
    const rangeEnd = fromDayKey(range.end);

    if (event.frequency === 'none') {
      if (event.startDate >= range.start && event.startDate <= range.end) {
        push(event, event.startDate);
      }
      continue;
    }

    if (event.frequency === 'daily') {
      const first = clampKey(event.startDate, range);
      const lastBound = until ? toDayKey(until) : range.end;
      const last = lastBound < range.end ? lastBound : range.end;
      if (first > last) continue;
      for (let d = fromDayKey(first); d.getTime() <= fromDayKey(last).getTime(); d = addUtcDays(d, 1)) {
        push(event, toDayKey(d));
      }
      continue;
    }

    if (event.frequency === 'weekly') {
      // Ancora no mesmo dia da semana de startDate; passo de 7 dias.
      let d = start;
      if (d.getTime() < rangeStart.getTime()) {
        const diffDays = Math.ceil((rangeStart.getTime() - d.getTime()) / 86_400_000);
        const step = Math.ceil(diffDays / 7) * 7;
        d = addUtcDays(d, step);
      }
      for (; d.getTime() <= rangeEnd.getTime(); d = addUtcDays(d, 7)) {
        if (until && d.getTime() > until.getTime()) break;
        push(event, toDayKey(d));
      }
      continue;
    }

    // monthly: itera mês a mês ancorando no dia do mês de startDate; pula meses
    // que não têm esse dia (ex.: dia 31 em fevereiro).
    const anchorDay = start.getUTCDate();
    let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 1));
    const limitEnd = until && until.getTime() < rangeEnd.getTime() ? until : rangeEnd;
    while (cursor.getTime() <= limitEnd.getTime()) {
      const year = cursor.getUTCFullYear();
      const month = cursor.getUTCMonth();
      const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      cursor = new Date(Date.UTC(year, month + 1, 1));
      if (anchorDay > daysInMonth) continue; // mês sem o dia -> omitido
      const occ = new Date(Date.UTC(year, month, anchorDay));
      if (occ.getTime() < start.getTime()) continue;
      if (until && occ.getTime() > until.getTime()) continue;
      if (occ.getTime() < rangeStart.getTime() || occ.getTime() > rangeEnd.getTime()) continue;
      push(event, toDayKey(occ));
    }
  }

  // Ordena por dia e, dentro do dia, por hora (dia inteiro por último).
  occurrences.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const am = a.startMinutes ?? Number.POSITIVE_INFINITY;
    const bm = b.startMinutes ?? Number.POSITIVE_INFINITY;
    return am - bm;
  });

  return occurrences;
}

/** Agrupa ocorrências por DayKey para render do mês. */
export function occurrencesByDay(occs: Occurrence[]): Record<DayKey, Occurrence[]> {
  const map: Record<DayKey, Occurrence[]> = {};
  for (const occ of occs) {
    (map[occ.date] ??= []).push(occ);
  }
  return map;
}

/** Um dia da grade do mês, com marcação de pertencimento ao mês exibido. */
export interface GridDay {
  date: DayKey;
  inMonth: boolean;
}

/**
 * Constrói a grade do mês (semanas domingo→sábado). A primeira semana começa no
 * domingo da semana do dia 1; a última termina no sábado do último dia do mês.
 */
export function buildMonthGrid(monthKey: string /* yyyy-MM */): GridDay[][] {
  const [year, month] = monthKey.split('-').map(Number);
  const firstOfMonth = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, 1));
  const lastOfMonth = new Date(Date.UTC(year ?? 1970, month ?? 1, 0));

  let cursor = weekStart(firstOfMonth);
  const lastWeekEnd = addUtcDays(weekStart(lastOfMonth), 6);

  const weeks: GridDay[][] = [];
  while (cursor.getTime() <= lastWeekEnd.getTime()) {
    const week: GridDay[] = [];
    for (let i = 0; i < 7; i++) {
      const day = addUtcDays(cursor, i);
      week.push({ date: toDayKey(day), inMonth: day.getUTCMonth() === firstOfMonth.getUTCMonth() });
    }
    weeks.push(week);
    cursor = addUtcDays(cursor, 7);
  }

  return weeks;
}

const MONTHS_FULL_PT = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

/** Rótulo do mês legível (ex.: "dezembro de 2026"). */
export function monthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  const name = MONTHS_FULL_PT[(month ?? 1) - 1] ?? '';
  return `${name} de ${year}`;
}

/** Soma (ou subtrai) meses a um monthKey (yyyy-MM), normalizando o ano. */
export function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const base = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1 + delta, 1));
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** MonthKey (yyyy-MM) de uma DayKey. */
export function monthKeyOf(dayKey: DayKey): string {
  return dayKey.slice(0, 7);
}

/** Primeira e última DayKey do mês (range inclusivo para expansão). */
export function monthDateRange(monthKey: string): DayRange {
  const [year, month] = monthKey.split('-').map(Number);
  const first = new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, 1));
  const last = new Date(Date.UTC(year ?? 1970, month ?? 1, 0));
  return { start: toDayKey(first), end: toDayKey(last) };
}

/** DayKey do domingo da semana que contém a dayKey dada (base UTC). */
export function weekStartKey(dayKey: DayKey): DayKey {
  return toDayKey(weekStart(fromDayKey(dayKey)));
}

/** Constrói a grade de uma semana (domingo→sábado) com 7 dias. */
export function buildWeekGrid(anchorDayKey: DayKey): GridDay[] {
  const start = fromDayKey(weekStartKey(anchorDayKey));
  return Array.from({ length: 7 }, (_, i) => ({ date: toDayKey(addUtcDays(start, i)), inMonth: true }));
}

/** Range (domingo→sábado, inclusivo) da semana que contém a dayKey dada. */
export function weekDateRange(anchorDayKey: DayKey): DayRange {
  const start = fromDayKey(weekStartKey(anchorDayKey));
  return { start: toDayKey(start), end: toDayKey(addUtcDays(start, 6)) };
}

const MONTHS_SHORT_PT = [
  'jan.',
  'fev.',
  'mar.',
  'abr.',
  'mai.',
  'jun.',
  'jul.',
  'ago.',
  'set.',
  'out.',
  'nov.',
  'dez.',
];

/** Soma (ou subtrai) semanas a uma dayKey (yyyy-MM-dd), em base UTC. */
export function shiftWeekKey(anchorDayKey: DayKey, deltaWeeks: number): DayKey {
  return toDayKey(addUtcDays(fromDayKey(anchorDayKey), deltaWeeks * 7));
}

/** Rótulo legível de uma semana (ex.: "5 – 11 de jan. de 2026"). */
export function weekLabel(anchorDayKey: DayKey): string {
  const range = weekDateRange(anchorDayKey);
  const start = fromDayKey(range.start);
  const end = fromDayKey(range.end);
  const startMonth = MONTHS_SHORT_PT[start.getUTCMonth()];
  const endMonth = MONTHS_SHORT_PT[end.getUTCMonth()];
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  const startDay = start.getUTCDate();
  const endDay = end.getUTCDate();
  if (startYear !== endYear) {
    return `${startDay} de ${startMonth} de ${startYear} – ${endDay} de ${endMonth} de ${endYear}`;
  }
  if (startMonth !== endMonth) {
    return `${startDay} de ${startMonth} – ${endDay} de ${endMonth} de ${endYear}`;
  }
  return `${startDay} – ${endDay} de ${startMonth} de ${endYear}`;
}

/** Duração em minutos de uma ocorrência com horário (0 se incompleta). */
export function occurrenceDuration(occ: Occurrence): number {
  if (occ.startMinutes == null || occ.endMinutes == null) return 0;
  return Math.max(0, occ.endMinutes - occ.startMinutes);
}

export interface StudySummary {
  /** Minutos planejados (soma das durações dos blocos de estudo). */
  plannedMinutes: number;
  /** Minutos concluídos (apenas blocos com doneAt preenchido). */
  doneMinutes: number;
  plannedBlocks: number;
  doneBlocks: number;
}

/**
 * Resumo de progresso dos blocos de estudo no range (DayKeys inclusivas).
 * Considera apenas ocorrências `kind === 'study'` cujo dia cai no range.
 */
export function summarizeStudy(
  occurrences: Occurrence[],
  range: DayRange,
): StudySummary {
  let plannedMinutes = 0;
  let doneMinutes = 0;
  let plannedBlocks = 0;
  let doneBlocks = 0;

  for (const occ of occurrences) {
    if (occ.kind !== 'study') continue;
    if (occ.date < range.start || occ.date > range.end) continue;
    const duration = occurrenceDuration(occ);
    plannedMinutes += duration;
    plannedBlocks += 1;
    if (occ.doneAt) {
      doneMinutes += duration;
      doneBlocks += 1;
    }
  }

  return { plannedMinutes, doneMinutes, plannedBlocks, doneBlocks };
}

/** Primeira hora mostrada no eixo do time-grid semanal. */
export const GRID_START_HOUR = 6;
/** Última hora (inclusive) mostrada no eixo do time-grid semanal. */
export const GRID_END_HOUR = 23;
/** Quantidade de horas no eixo do time-grid. */
export const GRID_HOURS = GRID_END_HOUR - GRID_START_HOUR + 1;

/**
 * Offset vertical (px) de um horário em minutos dentro do time-grid, dado o
 * `startMinutes` e a altura de uma hora. Pode ser negativo para horários antes
 * de `GRID_START_HOUR` (o caller faz clamp visual).
 */
export function minutesToOffset(minutes: number, hourHeight: number): number {
  return ((minutes - GRID_START_HOUR * 60) / 60) * hourHeight;
}

/**
 * Posição e altura (px) de um bloco no time-grid, recortado ao intervalo
 * [GRID_START_HOUR, GRID_END_HOUR]. Retorna null para eventos sem horário.
 */
export function blockPosition(
  occ: Occurrence,
  hourHeight: number,
): { top: number; height: number } | null {
  if (occ.startMinutes == null) return null;
  const gridStart = GRID_START_HOUR * 60;
  const gridEnd = (GRID_END_HOUR + 1) * 60;
  const start = Math.max(occ.startMinutes, gridStart);
  const endRaw = occ.endMinutes ?? occ.startMinutes + 30;
  const end = Math.min(Math.max(endRaw, start + 15), gridEnd);
  const top = minutesToOffset(start, hourHeight);
  const height = ((end - start) / 60) * hourHeight;
  return { top, height: Math.max(height, 16) };
}

