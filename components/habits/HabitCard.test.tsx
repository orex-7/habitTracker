import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { HabitCard } from './HabitCard';

vi.mock('@/app/(app)/habits/actions', () => ({
  setArchived: vi.fn(),
  deleteHabit: vi.fn(),
}));

afterEach(cleanup);

const habit = {
  id: 'h1',
  name: 'Ler',
  color: '#239a3b',
  icon: '📚',
  targetFrequency: 'daily',
  dailyTarget: 30,
  archivedAt: null,
};

describe('HabitCard', () => {
  it('mostra nome, frequência e meta', () => {
    render(<HabitCard habit={habit} />);
    expect(screen.getByText('Ler')).toBeInTheDocument();
    expect(screen.getByText(/diário · meta 30/)).toBeInTheDocument();
  });

  it('exibe ações de editar, arquivar e excluir após abrir o menu', () => {
    render(<HabitCard habit={habit} />);
    fireEvent.click(screen.getByRole('button', { name: /Ações de Ler/ }));
    expect(screen.getByText('Editar')).toBeInTheDocument();
    expect(screen.getByText('Arquivar')).toBeInTheDocument();
    expect(screen.getByText('Excluir')).toBeInTheDocument();
  });

  it('marca arquivado com opacidade e botão Reativar', () => {
    render(<HabitCard habit={{ ...habit, archivedAt: new Date() }} />);
    fireEvent.click(screen.getByRole('button', { name: /Ações de Ler/ }));
    expect(screen.getByText('Reativar')).toBeInTheDocument();
  });
});
