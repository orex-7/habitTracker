import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { HabitHeatmap } from './HabitHeatmap';
import { buildHeatmapWeeks } from '@/lib/heatmap';
import { toDayKey, fromDayKey } from '@/lib/dates';

afterEach(cleanup);

const range = { start: new Date(Date.UTC(2026, 0, 1)), end: new Date(Date.UTC(2026, 0, 31)) };

describe('HabitHeatmap', () => {
  it('renderiza uma célula por dia com aria-label e nível', () => {
    const weeks = buildHeatmapWeeks(range, { '2026-01-05': 3 }, 3);
    const { container } = render(<HabitHeatmap weeks={weeks} dailyTarget={3} />);

    const cells = container.querySelectorAll('button[data-date]');
    expect(cells.length).toBe(31);

    const cell = container.querySelector('button[data-date="2026-01-05"]');
    expect(cell).toHaveAttribute('data-level', '4');
    expect(cell?.getAttribute('aria-label')).toContain('3 de 3');
  });

  it('dispara onDayClick com a data do dia', () => {
    const weeks = buildHeatmapWeeks(range, {}, 1);
    const onClick = vi.fn();
    const { container } = render(
      <HabitHeatmap weeks={weeks} dailyTarget={1} onDayClick={onClick} />,
    );

    fireEvent.click(container.querySelector('button[data-date="2026-01-10"]')!);
    expect(onClick).toHaveBeenCalledWith('2026-01-10');
  });

  it('mostra a legenda menos→mais', () => {
    const weeks = buildHeatmapWeeks(range, {}, 1);
    render(<HabitHeatmap weeks={weeks} dailyTarget={1} />);
    expect(screen.getByText('Menos')).toBeInTheDocument();
    expect(screen.getByText('Mais')).toBeInTheDocument();
  });

  it('marca o dia de hoje com aria-current', () => {
    const today = toDayKey(new Date());
    const r = { start: fromDayKey(today), end: fromDayKey(today) };
    const weeks = buildHeatmapWeeks(r, {}, 1);
    const { container } = render(<HabitHeatmap weeks={weeks} dailyTarget={1} today={today} />);
    const cell = container.querySelector(`button[data-date="${today}"]`);
    expect(cell).toHaveAttribute('aria-current', 'date');
  });

  it('renderiza 365 dias em menos de 100ms (requisito de performance)', () => {
    const start = new Date(Date.UTC(2026, 0, 1));
    const end = new Date(Date.UTC(2026, 11, 31));
    const weeks = buildHeatmapWeeks({ start, end }, {}, 1);
    const totalDays = weeks.flatMap((w) => w.days).length;
    expect(totalDays).toBe(365);

    const t0 = performance.now();
    const { container } = render(<HabitHeatmap weeks={weeks} dailyTarget={1} />);
    const elapsed = performance.now() - t0;

    const cells = container.querySelectorAll('button[data-date]');
    expect(cells.length).toBe(365);
    expect(elapsed).toBeLessThan(100);
  });
});
