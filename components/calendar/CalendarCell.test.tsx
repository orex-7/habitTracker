import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { CalendarCell } from './CalendarCell';
import type { GridDay, Occurrence } from '@/lib/calendar';

afterEach(cleanup);

const day: GridDay = { date: '2026-03-10', inMonth: true };

function occ(partial: Partial<Occurrence>): Occurrence {
  return {
    eventId: 'e1',
    date: '2026-03-10',
    title: 'Evento',
    color: '#1c7ed6',
    startMinutes: null,
    endMinutes: null,
    description: null,
    kind: 'event',
    deckId: null,
    doneAt: null,
    ...partial,
  };
}

describe('CalendarCell', () => {
  it('renderiza o número do dia', () => {
    render(
      <CalendarCell day={day} occurrences={[]} onDayClick={() => {}} onEventClick={() => {}} />,
    );
    expect(screen.getByText('10')).toBeInTheDocument();
  });

  it('renderiza chips de eventos com título', () => {
    const occs = [
      occ({ eventId: 'a', title: 'Consulta', startMinutes: 540 }),
      occ({ eventId: 'b', title: 'Reunião' }),
    ];
    render(
      <CalendarCell day={day} occurrences={occs} onDayClick={() => {}} onEventClick={() => {}} />,
    );
    expect(screen.getByText('Consulta')).toBeInTheDocument();
    expect(screen.getByText('Reunião')).toBeInTheDocument();
    expect(screen.getByText('09:00')).toBeInTheDocument();
  });

  it('destaca hoje via aria-current', () => {
    const { container } = render(
      <CalendarCell
        day={day}
        occurrences={[]}
        isToday
        onDayClick={() => {}}
        onEventClick={() => {}}
      />,
    );
    const btn = container.querySelector('[data-date="2026-03-10"]');
    expect(btn).toHaveAttribute('aria-current', 'date');
  });

  it('chama onDayClick ao clicar no número e onEventClick no chip', () => {
    const onDay = vi.fn();
    const onEvent = vi.fn();
    const { container } = render(
      <CalendarCell
        day={day}
        occurrences={[occ({ eventId: 'a', title: 'X' })]}
        onDayClick={onDay}
        onEventClick={onEvent}
      />,
    );
    fireEvent.click(container.querySelector('[data-date="2026-03-10"]')!);
    expect(onDay).toHaveBeenCalledWith('2026-03-10');
    fireEvent.click(screen.getByText('X'));
    expect(onEvent).toHaveBeenCalledWith('a');
  });
});
