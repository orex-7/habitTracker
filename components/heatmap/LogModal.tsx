'use client';

import { useEffect, useState, useTransition } from 'react';
import { upsertLog, deleteLog } from '@/app/(app)/logs/actions';
import { formatDisplay } from '@/lib/dates';

interface LogModalProps {
  open: boolean;
  onClose: () => void;
  habitId: string;
  habitName: string;
  day: string; // yyyy-MM-dd
  /** Valor atual do dia (0 = sem registro). */
  currentValue: number;
  /** Se o hábito é contável (meta > 1) ou booleano. */
  dailyTarget: number;
  currentNote?: string | null;
}

export function LogModal({
  open,
  onClose,
  habitId,
  habitName,
  day,
  currentValue,
  dailyTarget,
  currentNote,
}: LogModalProps) {
  const [value, setValue] = useState(currentValue);
  const [note, setNote] = useState(currentNote ?? '');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const counter = dailyTarget > 1;

  useEffect(() => {
    if (open) {
      setValue(currentValue);
      setNote(currentNote ?? '');
      setError(null);
    }
  }, [open, currentValue, currentNote]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const save = () => {
    startTransition(async () => {
      const res = await upsertLog({ habitId, date: day, value, note });
      if (res.ok) onClose();
      else setError(res.error ?? 'Falha ao salvar');
    });
  };

  const remove = () => {
    startTransition(async () => {
      const res = await deleteLog(habitId, day);
      if (res.ok) onClose();
      else setError(res.error ?? 'Falha ao remover');
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Registrar ${habitName} em ${formatDisplay(day)}`}
      onClick={onClose}
    >
      <div className="w-full max-w-sm rounded-lg border border-ink-700 bg-ink-850 p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{habitName}</h2>
        <p className="mb-4 text-sm text-ink-400">{formatDisplay(day)}</p>

        {counter ? (
          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Valor (meta: {dailyTarget})
            <input
              type="number"
              min={0}
              max={1000}
              value={value}
              onChange={(e) => setValue(Number(e.target.value))}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
              autoFocus
            />
          </label>
        ) : (
          <label className="flex items-center gap-2 text-sm text-ink-300">
            <input
              type="checkbox"
              checked={value > 0}
              onChange={(e) => setValue(e.target.checked ? 1 : 0)}
              className="h-4 w-4"
              autoFocus
            />
            Concluído
          </label>
        )}

        <label className="mt-3 flex flex-col gap-1 text-sm text-ink-300">
          Nota (opcional)
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={280}
            rows={2}
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
        </label>

        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <div className="mt-5 flex justify-between">
          <button
            type="button"
            onClick={remove}
            disabled={pending || currentValue === 0}
            className="rounded border border-red-900 px-3 py-2 text-sm text-red-400 hover:bg-red-950 disabled:opacity-40"
          >
            Limpar
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-700"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4 disabled:opacity-50"
            >
              {pending ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
