'use client';

import type { StudySummary as StudySummaryData } from '@/lib/calendar';

interface StudySummaryProps {
  summary: StudySummaryData;
}

/** Converte minutos em texto legível ("1h30" | "45min" | "0h"). */
function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0 && m === 0) return '0h';
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

/** KPIs de progresso dos blocos de estudo do período exibido. */
export function StudySummary({ summary }: StudySummaryProps) {
  const { plannedMinutes, doneMinutes, plannedBlocks, doneBlocks } = summary;
  const pct = plannedMinutes > 0 ? Math.round((doneMinutes / plannedMinutes) * 100) : 0;

  return (
    <div className="flex flex-wrap items-center gap-4 rounded border border-ink-700 bg-ink-850 p-3 text-sm">
      <div className="flex flex-col">
        <span className="text-xs uppercase text-ink-400">Planejado</span>
        <span className="text-lg font-semibold text-ink-100">{formatHours(plannedMinutes)}</span>
      </div>
      <div className="flex flex-col">
        <span className="text-xs uppercase text-ink-400">Concluído</span>
        <span className="text-lg font-semibold text-heat-3">{formatHours(doneMinutes)}</span>
      </div>
      <div className="flex flex-col">
        <span className="text-xs uppercase text-ink-400">Blocos</span>
        <span className="text-lg font-semibold text-ink-100">
          {doneBlocks}/{plannedBlocks}
        </span>
      </div>
      <div className="flex flex-1 flex-col items-end">
        <span className="text-xs uppercase text-ink-400">Progresso</span>
        <div
          className="mt-1 h-2 w-32 overflow-hidden rounded-full bg-ink-700"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Progresso do estudo na semana"
        >
          <div className="h-full bg-heat-3" style={{ width: `${pct}%` }} />
        </div>
        <span className="mt-0.5 text-xs text-ink-400">{pct}%</span>
      </div>
    </div>
  );
}
