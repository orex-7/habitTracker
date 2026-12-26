import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { EventModal, type EventFormValues } from './EventModal';

const createMock = vi.fn(async (_input: unknown) => ({ ok: true, id: 'new' }));
const updateMock = vi.fn(async (_id: string, _input: unknown) => ({ ok: true, id: 'e1' }));
const deleteMock = vi.fn(async (_id: string) => ({ ok: true }));
const setDoneMock = vi.fn(async (_id: string, _done: boolean) => ({ ok: true, id: 'e1' }));

vi.mock('@/app/(app)/calendar/actions', () => ({
  createEvent: (input: unknown) => createMock(input),
  updateEvent: (id: string, input: unknown) => updateMock(id, input),
  deleteEvent: (id: string) => deleteMock(id),
  setEventDone: (id: string, done: boolean) => setDoneMock(id, done),
}));

afterEach(cleanup);
beforeEach(() => {
  createMock.mockClear();
  updateMock.mockClear();
  deleteMock.mockClear();
  setDoneMock.mockClear();
});

const existing: EventFormValues = {
  id: 'e1',
  title: 'Consulta',
  description: 'check-up',
  color: '#e03131',
  startDate: '2026-03-10',
  startMinutes: 540,
  endMinutes: 600,
  frequency: 'weekly',
  repeatUntil: null,
  kind: 'event',
  deckId: null,
  doneAt: null,
};

const studyEvent: EventFormValues = {
  id: 's1',
  title: 'Estudar',
  description: null,
  color: '#1c7ed6',
  startDate: '2026-03-10',
  startMinutes: 480,
  endMinutes: 540,
  frequency: 'none',
  repeatUntil: null,
  kind: 'study',
  deckId: null,
  doneAt: null,
};

const decks = [{ id: 'd1', name: 'Biologia', color: '#239a3b' }];

describe('EventModal', () => {
  it('não renderiza quando fechado', () => {
    render(<EventModal open={false} onClose={() => {}} initialDate="2026-03-01" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('cria evento com os campos preenchidos', async () => {
    const onClose = vi.fn();
    render(<EventModal open onClose={onClose} initialDate="2026-03-05" />);

    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Novo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![0]).toMatchObject({
      title: 'Novo',
      startDate: '2026-03-05',
      frequency: 'none',
    });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('desabilita salvar sem título', () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-05" />);
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled();
  });

  it('valida hora final maior que a inicial', async () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-05" />);
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText('Início (opcional)'), { target: { value: '10:00' } });
    fireEvent.change(screen.getByLabelText('Fim (opcional)'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(screen.getByText(/hora final deve ser após/i)).toBeInTheDocument());
    expect(createMock).not.toHaveBeenCalled();
  });

  it('edita evento existente (chama updateEvent)', async () => {
    const onClose = vi.fn();
    render(<EventModal open onClose={onClose} initialDate="2026-03-10" event={existing} />);

    expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Consulta');
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Editado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(updateMock).toHaveBeenCalledTimes(1));
    expect(updateMock.mock.calls[0]![0]).toBe('e1');
    expect(updateMock.mock.calls[0]![1]).toMatchObject({ title: 'Editado' });
  });

  it('exclui evento existente', async () => {
    const onClose = vi.fn();
    render(<EventModal open onClose={onClose} initialDate="2026-03-10" event={existing} />);
    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await waitFor(() => expect(deleteMock).toHaveBeenCalledWith('e1'));
  });

  it('cria bloco de estudo com duração e deck', async () => {
    const onClose = vi.fn();
    render(
      <EventModal open onClose={onClose} initialDate="2026-03-05" decks={decks} />,
    );

    fireEvent.click(screen.getByLabelText('Bloco de estudo'));
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Biologia' } });
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '08:00' } });
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '09:30' } });
    fireEvent.change(screen.getByLabelText('Deck (opcional)'), { target: { value: 'd1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
    expect(createMock.mock.calls[0]![0]).toMatchObject({
      title: 'Biologia',
      kind: 'study',
      deckId: 'd1',
      startMinutes: 480,
      endMinutes: 570,
    });
  });

  it('exige fim ao salvar bloco de estudo', async () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-05" decks={decks} />);
    fireEvent.click(screen.getByLabelText('Bloco de estudo'));
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Biologia' } });
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '08:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));

    await waitFor(() =>
      expect(screen.getByText(/informe a duração do bloco/i)).toBeInTheDocument(),
    );
    expect(createMock).not.toHaveBeenCalled();
  });

  it('mostra duração derivada do bloco de estudo', () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-10" event={studyEvent} decks={decks} />);
    expect(screen.getByText(/duração: 1h/i)).toBeInTheDocument();
  });

  it('marca bloco de estudo como concluído', async () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-10" event={studyEvent} decks={decks} />);
    fireEvent.click(screen.getByRole('button', { name: /marcar como concluído/i }));
    await waitFor(() => expect(setDoneMock).toHaveBeenCalledWith('s1', true));
  });

  it('não mostra seleção de deck para evento livre', () => {
    render(<EventModal open onClose={() => {}} initialDate="2026-03-10" event={existing} decks={decks} />);
    expect(screen.queryByLabelText('Deck (opcional)')).not.toBeInTheDocument();
  });
});
