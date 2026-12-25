'use client';

import { INTENSITY_CLASS, type DayCell } from '@/lib/heatmap';

interface HeatmapCellProps {
  cell: DayCell;
  /** Rótulo acessível, ex.: "5 de mar. de 2026: 12 de 30". */
  label: string;
  /** Se é o dia de hoje. */
  isToday?: boolean;
  onClick?: (date: string) => void;
}

export function HeatmapCell({ cell, label, isToday, onClick }: HeatmapCellProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-current={isToday ? 'date' : undefined}
      title={label}
      data-date={cell.date}
      data-level={cell.intensity}
      onClick={() => onClick?.(cell.date)}
      className={`h-3 w-3 rounded-sm ${INTENSITY_CLASS[cell.intensity]} outline-offset-1 hover:ring-1 hover:ring-ink-100 focus-visible:ring-2 focus-visible:ring-ink-100 ${
        isToday ? 'ring-2 ring-ink-100' : ''
      }`}
    />
  );
}
