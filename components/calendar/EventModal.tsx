'use client';

import { useEffect, useState, useTransition } from 'react';
import { createEvent, updateEvent, deleteEvent, setEventDone } from '@/app/(app)/calendar/actions';
import { EVENT_FREQUENCIES, type EventFrequency } from '@/lib/schemas';
import { formatDisplay } from '@/lib/dates';
import type { EventKind } from '@/lib/calendar';

export const EVENT_COLORS = ['#1c7ed6', '#239a3b', '#9c36b5', '#e8590c', '#e03131', '#0ca678'];

const FREQUENCY_LABELS: Record<EventFrequency, string> = {
  none: 'Não repete',
  daily: 'Diariamente',
  weekly: 'Semanalmente',
  monthly: 'Mensalmente',
};

/** Opção de deck para vincular a um bloco de estudo. */
export interface DeckOption {
  id: string;
  name: string;
  color: string;
}

export interface EventFormValues {
  id: string;
  title: string;
  description: string | null;
  color: string;
  startDate: string;
  startMinutes: number | null;
  endMinutes: number | null;
  frequency: EventFrequency;
  repeatUntil: string | null;
  kind: EventKind;
  deckId: string | null;
  doneAt: string | null;
}

interface EventModalProps {
  open: boolean;
  onClose: () => void;
  /** Data pré-selecionada ao criar (yyyy-MM-dd). Ignorada em edição. */
  initialDate: string;
  /** Evento para editar; ausente = modo criar. */
  event?: EventFormValues | null;
  /** Decks disponíveis para vincular a um bloco de estudo. */
  decks?: DeckOption[];
}

/** Converte "HH:MM" em minutos desde a meia-noite (ou null se vazio). */
function parseTime(value: string): number | null {
  if (!value) return null;
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/** Converte minutos desde a meia-noite em "HH:MM" (ou '' se null). */
function formatTime(minutes: number | null): string {
  if (minutes == null) return '';
  const h = String(Math.floor(minutes / 60)).padStart(2, '0');
  const m = String(minutes % 60).padStart(2, '0');
  return `${h}:${m}`;
}

/** Duração legível em minutos ("1h30" | "45min"). */
function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function EventModal({ open, onClose, initialDate, event, decks = [] }: EventModalProps) {
  const editing = !!event;
  const [kind, setKind] = useState<EventKind>('event');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(EVENT_COLORS[0]!);
  const [startDate, setStartDate] = useState(initialDate);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [frequency, setFrequency] = useState<EventFrequency>('none');
  const [repeatUntil, setRepeatUntil] = useState('');
  const [deckId, setDeckId] = useState('');
  const [doneAt, setDoneAt] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (event) {
      setKind(event.kind);
      setTitle(event.title);
      setDescription(event.description ?? '');
      setColor(event.color);
      setStartDate(event.startDate);
      setStartTime(formatTime(event.startMinutes));
      setEndTime(formatTime(event.endMinutes));
      setFrequency(event.frequency);
      setRepeatUntil(event.repeatUntil ?? '');
      setDeckId(event.deckId ?? '');
      setDoneAt(event.doneAt);
    } else {
      setKind('event');
      setTitle('');
      setDescription('');
      setColor(EVENT_COLORS[0]!);
      setStartDate(initialDate);
      setStartTime('');
      setEndTime('');
      setFrequency('none');
      setRepeatUntil('');
      setDeckId('');
      setDoneAt(null);
    }
  }, [open, event, initialDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const study = kind === 'study';
  const startMinutes = parseTime(startTime);
  const endMinutes = parseTime(endTime);
  const duration =
    startMinutes != null && endMinutes != null && endMinutes > startMinutes
      ? endMinutes - startMinutes
      : null;

  const buildInput = () => ({
    title,
    description,
    color,
    startDate,
    startMinutes,
    endMinutes,
    frequency,
    repeatUntil: repeatUntil || null,
    kind,
    deckId: study && deckId ? deckId : null,
  });

  const save = () => {
    const input = buildInput();
    if (input.endMinutes != null && (input.startMinutes == null || input.endMinutes <= input.startMinutes)) {
      setError('Hora final deve ser após a inicial');
      return;
    }
    if (study) {
      if (input.startMinutes == null) {
        setError('Informe o início do bloco');
        return;
      }
      if (input.endMinutes == null) {
        setError('Informe a duração do bloco');
        return;
      }
    }
    startTransition(async () => {
      setError(null);
      const res = editing ? await updateEvent(event!.id, input) : await createEvent(input);
      if (res.ok) onClose();
      else setError(res.error ?? 'Falha ao salvar');
    });
  };

  const remove = () => {
    if (!editing) return;
    startTransition(async () => {
      const res = await deleteEvent(event!.id);
      if (res.ok) onClose();
      else setError(res.error ?? 'Falha ao remover');
    });
  };

  const toggleDone = () => {
    if (!editing || !study) return;
    const next = !doneAt;
    startTransition(async () => {
      const res = await setEventDone(event!.id, next);
      if (res.ok) setDoneAt(next ? new Date().toISOString().slice(0, 10) : null);
      else setError(res.error ?? 'Falha ao atualizar');
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Editar evento' : 'Novo evento'}
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-ink-700 bg-ink-850 p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">{editing ? 'Editar evento' : 'Novo evento'}</h2>
        <p className="mb-4 text-sm text-ink-400">{formatDisplay(startDate)}</p>

        <div className="flex flex-col gap-3">
          <fieldset className="flex flex-col gap-1 text-sm text-ink-300">
            <legend className="mb-1">Tipo</legend>
            <div className="flex gap-2">
              {(['event', 'study'] as const).map((k) => (
                <label key={k} className="cursor-pointer">
                  <input
                    type="radio"
                    name="event-kind"
                    value={k}
                    checked={kind === k}
                    onChange={() => setKind(k)}
                    className="peer sr-only"
                  />
                  <span className="block rounded border border-ink-600 px-3 py-1.5 peer-checked:border-heat-4 peer-checked:bg-ink-700 peer-checked:text-ink-100">
                    {k === 'event' ? 'Evento' : 'Bloco de estudo'}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Título
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              maxLength={80}
              autoFocus
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
            />
          </label>

          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Descrição (opcional)
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={2}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
            />
          </label>

          <fieldset className="flex flex-col gap-1 text-sm text-ink-300">
            <legend className="mb-1">Cor</legend>
            <div className="flex gap-2">
              {EVENT_COLORS.map((c) => (
                <label key={c} className="cursor-pointer">
                  <input
                    type="radio"
                    name="event-color"
                    value={c}
                    checked={color === c}
                    onChange={() => setColor(c)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden
                    style={{ backgroundColor: c }}
                    className="block h-7 w-7 rounded-full ring-2 ring-transparent peer-checked:ring-ink-100"
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Data
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-44 rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
            />
          </label>

          <div className="flex gap-3">
            <label className="flex flex-col gap-1 text-sm text-ink-300">
              {study ? 'Início' : 'Início (opcional)'}
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-32 rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm text-ink-300">
              {study ? 'Fim' : 'Fim (opcional)'}
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-32 rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
              />
            </label>
          </div>

          {study && (
            <p className="text-xs text-ink-400">
              {duration != null ? `Duração: ${formatDuration(duration)}` : 'Informe início e fim.'}
            </p>
          )}

          {study && (
            <label className="flex flex-col gap-1 text-sm text-ink-300">
              Deck (opcional)
              <select
                value={deckId}
                onChange={(e) => setDeckId(e.target.value)}
                className="rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
              >
                <option value="">Sem deck</option>
                {decks.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Repetição
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as EventFrequency)}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
            >
              {EVENT_FREQUENCIES.map((f) => (
                <option key={f} value={f}>
                  {FREQUENCY_LABELS[f]}
                </option>
              ))}
            </select>
          </label>

          {frequency !== 'none' && (
            <label className="flex flex-col gap-1 text-sm text-ink-300">
              Repetir até (opcional)
              <input
                type="date"
                value={repeatUntil}
                min={startDate}
                onChange={(e) => setRepeatUntil(e.target.value)}
                className="w-44 rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
              />
            </label>
          )}

          {editing && frequency !== 'none' && (
            <p className="text-xs text-ink-400">Alterações/exclusão afetam todas as ocorrências.</p>
          )}

          {editing && study && (
            <button
              type="button"
              onClick={toggleDone}
              disabled={pending}
              className={`self-start rounded border px-3 py-1.5 text-sm disabled:opacity-40 ${
                doneAt
                  ? 'border-heat-4 text-heat-3 hover:bg-ink-800'
                  : 'border-ink-600 text-ink-100 hover:bg-ink-700'
              }`}
            >
              {doneAt ? '✓ Concluído — desmarcar' : 'Marcar como concluído'}
            </button>
          )}
        </div>

        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <div className="mt-5 flex justify-between">
          {editing ? (
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className="rounded border border-red-900 px-3 py-2 text-sm text-red-400 hover:bg-red-950 disabled:opacity-40"
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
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
              disabled={pending || title.trim().length === 0}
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
