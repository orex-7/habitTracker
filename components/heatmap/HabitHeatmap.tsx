'use client';

import { useEffect, useMemo, useRef } from 'react';
import { fromDayKey, formatDisplay, monthAbbr } from '@/lib/dates';
import { weekdayOf, type HeatmapWeek } from '@/lib/heatmap';
import { HeatmapCell } from './HeatmapCell';
import { HeatmapLegend } from './HeatmapLegend';

const WEEKDAY_LABELS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

interface HabitHeatmapProps {
  weeks: HeatmapWeek[];
  dailyTarget: number;
  /** Data de hoje (yyyy-MM-dd) para destacar. */
  today?: string;
  onDayClick?: (date: string) => void;
}

export function HabitHeatmap({ weeks, dailyTarget, today, onDayClick }: HabitHeatmapProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Rola até o fim (o dia mais recente, "hoje") para não exigir rolagem manual.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks, today]);

  // Rótulo de mês a cada coluna cujo início cai em um mês novo.
  const monthLabels = useMemo(() => {
    let lastMonth = -1;
    return weeks.map((week) => {
      const month = fromDayKey(week.start).getUTCMonth();
      if (month !== lastMonth) {
        lastMonth = month;
        return monthAbbr(week.start);
      }
      return '';
    });
  }, [weeks]);

  return (
    <div className="flex flex-col gap-3">
      <div ref={scrollRef} className="heatmap-scroll overflow-x-auto pb-3">
        <div className="inline-flex flex-col gap-1 pr-3">
          {/* Rótulos de mês */}
          <div className="ml-8 flex gap-1" aria-hidden>
            {monthLabels.map((label, i) => (
              <span key={i} className="w-3 text-[10px] leading-3 text-ink-400">
                {label}
              </span>
            ))}
          </div>

          <div className="flex gap-1">
            {/* Rótulos de dia da semana (linhas) */}
            <div className="mr-1 flex flex-col gap-1" aria-hidden>
              {WEEKDAY_LABELS.map((d, i) => (
                <span
                  key={d}
                  className="flex h-3 w-6 items-center text-[10px] leading-3 text-ink-400"
                >
                  {i % 2 === 1 ? d : ''}
                </span>
              ))}
            </div>

            {/* Colunas = semanas */}
            <div className="flex gap-1">
              {weeks.map((week) => (
                <div key={week.start} className="flex flex-col gap-1">
                  {Array.from({ length: 7 }).map((_, row) => {
                    const cell = week.days.find((d) => weekdayOf(d.date) === row);
                    if (!cell) {
                      return <span key={row} className="h-3 w-3" aria-hidden />;
                    }
                    const label = `${formatDisplay(cell.date)}: ${cell.value} de ${dailyTarget}`;
                    return (
                      <HeatmapCell
                        key={cell.date}
                        cell={cell}
                        label={label}
                        isToday={cell.date === today}
                        onClick={onDayClick}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <HeatmapLegend />
    </div>
  );
}
