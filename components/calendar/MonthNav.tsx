import Link from 'next/link';
import { monthLabel, shiftMonthKey, shiftWeekKey, weekLabel } from '@/lib/calendar';

export type CalendarView = 'month' | 'week';

interface MonthNavProps {
  view: CalendarView;
  monthKey: string; // yyyy-MM
  anchorDayKey: string; // yyyy-MM-dd (usado na visão semanal)
}

/** Navegação ‹ período › via query params `?m=YYYY-MM&view=&d=YYYY-MM-DD`. */
export function MonthNav({ view, monthKey, anchorDayKey }: MonthNavProps) {
  let label: string;
  let prevHref: string;
  let nextHref: string;
  let prevLabel: string;
  let nextLabel: string;

  if (view === 'week') {
    const prevDay = shiftWeekKey(anchorDayKey, -1);
    const nextDay = shiftWeekKey(anchorDayKey, 1);
    label = weekLabel(anchorDayKey);
    prevHref = `/calendar?view=week&d=${prevDay}`;
    nextHref = `/calendar?view=week&d=${nextDay}`;
    prevLabel = `Semana anterior: ${weekLabel(prevDay)}`;
    nextLabel = `Próxima semana: ${weekLabel(nextDay)}`;
  } else {
    const prev = shiftMonthKey(monthKey, -1);
    const next = shiftMonthKey(monthKey, 1);
    label = monthLabel(monthKey);
    prevHref = `/calendar?m=${prev}`;
    nextHref = `/calendar?m=${next}`;
    prevLabel = `Mês anterior: ${monthLabel(prev)}`;
    nextLabel = `Próximo mês: ${monthLabel(next)}`;
  }

  const monthWeekHref = view === 'month' ? null : `/calendar?m=${monthKey}`;
  const weekHref =
    view === 'week' ? null : `/calendar?view=week&d=${anchorDayKey}`;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href={prevHref}
            aria-label={prevLabel}
            className="rounded border border-ink-600 px-3 py-1.5 text-sm text-ink-100 hover:bg-ink-800"
          >
            ‹
          </Link>
          <h2 className="min-w-44 text-center text-lg font-semibold capitalize">{label}</h2>
          <Link
            href={nextHref}
            aria-label={nextLabel}
            className="rounded border border-ink-600 px-3 py-1.5 text-sm text-ink-100 hover:bg-ink-800"
          >
            ›
          </Link>
        </div>

        <div className="flex rounded border border-ink-600 text-sm">
          <Link
            href={monthWeekHref ?? '#'}
            aria-current={view === 'month' ? 'page' : undefined}
            className={`rounded-l px-3 py-1.5 ${
              view === 'month' ? 'bg-ink-700 text-ink-100' : 'text-ink-300 hover:bg-ink-800'
            }`}
          >
            Mês
          </Link>
          <Link
            href={weekHref ?? '#'}
            aria-current={view === 'week' ? 'page' : undefined}
            className={`rounded-r px-3 py-1.5 ${
              view === 'week' ? 'bg-ink-700 text-ink-100' : 'text-ink-300 hover:bg-ink-800'
            }`}
          >
            Semana
          </Link>
        </div>
      </div>
    </div>
  );
}
