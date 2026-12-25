/** Chave canônica de um dia, no formato yyyy-MM-dd (dia de calendário). */
export type DayKey = string;

/**
 * Converte uma Date para chave de dia (yyyy-MM-dd) usando componentes UTC.
 *
 * Guardamos os dias como um valor de calendário "neutro" (UTC midnight).
 * Assim o servidor (que pode rodar em UTC) e o navegador (em qualquer fuso)
 * concordam sobre qual dia é qual, evitando o bug de "dia anterior/seguinte".
 */
export function toDayKey(date: Date | string): DayKey {
  const d = typeof date === 'string' ? new Date(date) : date;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Converte uma chave de dia (yyyy-MM-dd) para Date à meia-noite UTC. */
export function fromDayKey(key: DayKey): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

/**
 * Normaliza uma chave de dia para o Date canônico usado no banco:
 * meia-noite UTC. É o valor gravado em HabitLog.date, garantindo consistência
 * do unique(habitId, date) independentemente do fuso do processo.
 */
export function localDayToDate(key: DayKey): Date {
  return fromDayKey(key);
}

/**
 * Chave de dia (yyyy-MM-dd) lendo os componentes **UTC** de uma Date.
 *
 * Use quando a Date já representa um dia de calendário (meia-noite UTC, como
 * as datas gravadas em HabitLog.date) ou no servidor, onde queremos uma base
 * estável independente do fuso do processo.
 */
export function todayKey(now: Date = new Date()): DayKey {
  return toDayKey(now);
}

/**
 * Chave do dia **local do usuário** (componentes no fuso do navegador).
 * É o "hoje" correto para exibir/registrar no cliente, sem depender do fuso
 * do servidor. Componentes client chamam via `useToday()`.
 */
export function localDayKey(now: Date = new Date()): DayKey {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MONTHS_PT = [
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

/** Formata para exibição em pt-BR (ex.: "5 de mar. de 2026"), lendo em UTC. */
export function formatDisplay(date: Date | string): string {
  const key = typeof date === 'string' ? date.slice(0, 10) : toDayKey(date);
  const [y, m, d] = key.split('-').map(Number);
  return `${d} de ${MONTHS_PT[(m ?? 1) - 1]} de ${y}`;
}

/** Abreviação do mês (ex.: "mar.") de uma chave de dia. */
export function monthAbbr(key: DayKey): string {
  const [, m] = key.split('-').map(Number);
  return MONTHS_PT[(m ?? 1) - 1] ?? '';
}

export interface DateRange {
  start: Date;
  end: Date;
}

/** Retorna o range dos últimos N meses (inclusive), terminando hoje (UTC). */
export function lastNMonthsRange(months = 12, today = new Date()): DateRange {
  const end = fromDayKey(todayKey(today));
  const startDate = new Date(end);
  startDate.setUTCMonth(startDate.getUTCMonth() - months);
  const start = fromDayKey(toDayKey(startDate));
  return { start, end };
}

/** Retorna todas as chaves de dia (yyyy-MM-dd) no range, inclusive. */
export function eachDayKey({ start, end }: DateRange): DayKey[] {
  const keys: DayKey[] = [];
  const total = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  for (let i = 0; i <= total; i++) {
    keys.push(toDayKey(addUtcDays(start, i)));
  }
  return keys;
}

/** Soma (ou subtrai) N dias preservando a base UTC (sem DST/fuso). */
export function addUtcDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

/** Primeiro dia (domingo) da semana que contém a data — em base UTC. */
export function weekStart(date: Date): Date {
  return addUtcDays(date, -date.getUTCDay());
}

/** Último dia (sábado) da semana que contém a data — em base UTC. */
export function weekEnd(date: Date): Date {
  return addUtcDays(weekStart(date), 6);
}
