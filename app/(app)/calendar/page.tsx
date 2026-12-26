import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { todayKey, toDayKey } from '@/lib/dates';
import {
  buildMonthGrid,
  buildWeekGrid,
  expandOccurrences,
  monthDateRange,
  monthKeyOf,
  occurrencesByDay,
  summarizeStudy,
  weekDateRange,
  weekStartKey,
  type EventFrequency,
  type EventInput,
  type EventKind,
} from '@/lib/calendar';
import { MonthCalendar } from '@/components/calendar/MonthCalendar';
import { WeekCalendar } from '@/components/calendar/WeekCalendar';
import type { EventFormValues, DeckOption } from '@/components/calendar/EventModal';

export const dynamic = 'force-dynamic';

const MONTH_RE = /^\d{4}-\d{2}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: { m?: string; view?: string; d?: string };
}) {
  const userId = await getCurrentUserId();

  const view = searchParams.view === 'week' ? 'week' : 'month';
  const today = todayKey();

  // Default: mês/semana do servidor (UTC). Navegação por ?m= / ?d= corrige.
  const anchorDayKey =
    searchParams.d && DAY_RE.test(searchParams.d)
      ? searchParams.d
      : view === 'week'
        ? weekStartKey(today)
        : today;
  const monthKey =
    searchParams.m && MONTH_RE.test(searchParams.m) ? searchParams.m : monthKeyOf(anchorDayKey);

  const range = view === 'week' ? weekDateRange(anchorDayKey) : monthDateRange(monthKey);
  const firstDay = range.start;
  const lastDay = range.end;

  const [rows, deckRows] = await Promise.all([
    prisma.scheduledEvent.findMany({
      where: {
        userId,
        startDate: { lte: new Date(`${lastDay}T23:59:59.999Z`) },
        OR: [{ repeatUntil: null }, { repeatUntil: { gte: new Date(`${firstDay}T00:00:00.000Z`) } }],
      },
      orderBy: { startDate: 'asc' },
    }),
    prisma.deck.findMany({
      where: { userId, archivedAt: null },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, color: true },
    }),
  ]);

  const decks: DeckOption[] = deckRows;

  const events: EventInput[] = rows.map((e) => ({
    id: e.id,
    title: e.title,
    description: e.description,
    color: e.color,
    startDate: toDayKey(e.startDate),
    startMinutes: e.startMinutes,
    endMinutes: e.endMinutes,
    frequency: e.frequency as EventFrequency,
    repeatUntil: e.repeatUntil ? toDayKey(e.repeatUntil) : null,
    kind: e.kind as EventKind,
    deckId: e.deckId,
    doneAt: e.doneAt ? toDayKey(e.doneAt) : null,
  }));

  const occurrences = expandOccurrences(events, range);
  const byDay = occurrencesByDay(occurrences);
  const summary = summarizeStudy(occurrences, range);

  const eventsById: Record<string, EventFormValues> = {};
  for (const e of events) {
    eventsById[e.id] = {
      id: e.id,
      title: e.title,
      description: e.description,
      color: e.color,
      startDate: e.startDate,
      startMinutes: e.startMinutes,
      endMinutes: e.endMinutes,
      frequency: e.frequency,
      repeatUntil: e.repeatUntil,
      kind: e.kind,
      deckId: e.deckId,
      doneAt: e.doneAt,
    };
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Calendário</h1>
      <p className="-mt-4 text-sm text-ink-400">
        Clique num dia para criar um evento ou bloco de estudo; clique num item para editar.
      </p>

      {view === 'week' ? (
        <WeekCalendar
          monthKey={monthKey}
          anchorDayKey={anchorDayKey}
          days={buildWeekGrid(anchorDayKey)}
          occurrencesByDay={byDay}
          eventsById={eventsById}
          decks={decks}
          summary={summary}
        />
      ) : (
        <MonthCalendar
          monthKey={monthKey}
          anchorDayKey={anchorDayKey}
          grid={buildMonthGrid(monthKey)}
          occurrencesByDay={byDay}
          eventsById={eventsById}
          decks={decks}
        />
      )}
    </div>
  );
}
