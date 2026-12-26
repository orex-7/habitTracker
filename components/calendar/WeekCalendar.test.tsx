import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { WeekCalendar } from './WeekCalendar';
import {
  blockPosition,
  buildWeekGrid,
  occurrencesByDay,
  expandOccurrences,
  summarizeStudy,
  GRID_START_HOUR,
  weekDateRange,
  type Occurrence,
} from '@/lib/calendar';
import type { EventFormValues } from './EventModal';

afterEach(cleanup);

vi.mock('@/app/(app)/calendar/actions', () => ({
  createEvent: vi.fn(async () => ({ ok: true, id: 'new' })),
  updateEvent: vi.fn(async () => ({ ok: true, id: 'e1' })),
  deleteEvent: vi.fn(async () => ({ ok: true })),
  setEventDone: vi.fn(async () => ({ ok: true, id: 'e1' })),
}));

const anchor = '2026-03-10';
const days = buildWeekGrid(anchor);
const range = weekDateRange(anchor);

function makeEvent(partial: Partial<EventFormValues> & Pick<EventFormValues, 'id'>): EventFormValues {
  return {
    title: 'Evento',
    description: null,
    color: '#1c7ed6',
    startDate: '2026-03-10',
    startMinutes: null,
    endMinutes: null,
    frequency: 'none',
    repeatUntil: null,
    kind: 'event',
    deckId: null,
    doneAt: null,
    ...partial,
  };
}

function renderWeek(events: EventFormValues[]) {
  const occs = expandOccurrences(
    events.map((e) => ({ ...e, frequency: e.frequency })),
    range,
  );
  const eventsById: Record<string, EventFormValues> = {};
  for (const e of events) eventsById[e.id] = e;
  return render(
    <WeekCalendar
      monthKey="2026-03"
      anchorDayKey={anchor}
      days={days}
      occurrencesByDay={occurrencesByDay(occs)}
      eventsById={eventsById}
      decks={[]}
      summary={summarizeStudy(occs, range)}
    />,
  );
}

describe('WeekCalendar', () => {
  it('renderiza 7 dias dom→sáb', () => {
    const { container } = renderWeek([]);
    const cells = container.querySelectorAll('[data-date]');
    expect(cells).toHaveLength(7);
    expect(container.querySelector('[data-date="2026-03-08"]')).toBeInTheDocument();
    expect(container.querySelector('[data-date="2026-03-14"]')).toBeInTheDocument();
  });

  it('posiciona bloco por horário (top/height) conforme startMinutes', () => {
    const event = makeEvent({ id: 'e1', title: 'Reunião', startMinutes: 540, endMinutes: 600 });
    const { container } = renderWeek([event]);
    const chip = container.querySelector('[data-event-id="e1"]') as HTMLElement;
    expect(chip).toBeInTheDocument();
    // 09:00 → offset (540 - 360)/60 * 40 = 120px.
    expect(chip.style.top).toBe('120px');
    expect(screen.getByText('Reunião')).toBeInTheDocument();
  });

  it('coloca eventos sem horário na faixa "dia todo"', () => {
    const event = makeEvent({ id: 'e2', title: 'Feriado' });
    const { container } = renderWeek([event]);
    const chip = container.querySelector('span [data-event-id="e2"], [data-event-id="e2"]') as HTMLElement;
    expect(chip).toBeInTheDocument();
    // Não tem posição absoluta (não é bloco do corpo).
    expect(chip.style.position === '' || chip.style.position === 'static').toBe(true);
    expect(screen.getByText('Feriado')).toBeInTheDocument();
  });

  it('esmaece bloco de estudo concluído e mostra resumo', () => {
    const event = makeEvent({
      id: 's1',
      title: 'Estudar',
      kind: 'study',
      startMinutes: 480,
      endMinutes: 540,
      doneAt: '2026-03-10',
    });
    const { container } = renderWeek([event]);
    const chip = container.querySelector('[data-event-id="s1"]') as HTMLElement;
    expect(chip.className).toContain('line-through');
    // Resumo: 1h planejada e concluída.
    expect(screen.getByText('Planejado')).toBeInTheDocument();
    expect(screen.getAllByText('1h')).toHaveLength(2);
    expect(screen.getByText('1/1')).toBeInTheDocument();
  });

  it('abre o modal de criação ao clicar num dia', () => {
    renderWeek([]);
    fireEvent.click(screen.getAllByLabelText(/criar evento em/i)[0]!);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Novo evento')).toBeInTheDocument();
  });

  it('abre o modal de edição ao clicar num evento', () => {
    const event = makeEvent({ id: 'e1', title: 'Reunião', startMinutes: 540, endMinutes: 600 });
    renderWeek([event]);
    fireEvent.click(screen.getByText('Reunião'));
    expect(screen.getByText('Editar evento')).toBeInTheDocument();
  });
});

describe('blockPosition', () => {
  const occ: Occurrence = {
    eventId: 'e1',
    date: '2026-03-10',
    title: 'X',
    color: '#1c7ed6',
    startMinutes: 9 * 60,
    endMinutes: 10 * 60,
    description: null,
    kind: 'event',
    deckId: null,
    doneAt: null,
  };

  it('retorna null para evento sem horário', () => {
    expect(blockPosition({ ...occ, startMinutes: null }, 40)).toBeNull();
  });

  it('posiciona um bloco de 1h a partir de GRID_START_HOUR', () => {
    // GRID_START_HOUR=6 → 09:00 = 3h de offset.
    expect(blockPosition(occ, 40)).toEqual({ top: 120, height: 40 });
  });

  it('recorta bloco iniciando antes de GRID_START_HOUR', () => {
    const pos = blockPosition({ ...occ, startMinutes: 4 * 60, endMinutes: 7 * 60 }, 40);
    // Começa em 06:00 (top 0) e vai até 07:00 (1h).
    expect(pos).toEqual({ top: 0, height: 40 });
    expect(GRID_START_HOUR).toBe(6);
  });
});
