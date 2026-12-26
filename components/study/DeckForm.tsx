'use client';

import { useFormState, useFormStatus } from 'react-dom';
import type { FormState } from '@/app/(app)/study/decks/actions';

const COLORS = ['#1c7ed6', '#239a3b', '#9c36b5', '#e8590c', '#e03131', '#0ca678'];

export interface DeckFormValues {
  name?: string;
  description?: string | null;
  color?: string;
  newPerDay?: number;
  reviewsPerDay?: number;
  leechThreshold?: number;
  scheduler?: 'sm2' | 'fsrs';
}

interface DeckFormProps {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: DeckFormValues;
  submitLabel?: string;
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4 disabled:opacity-50"
    >
      {pending ? 'Salvando…' : label}
    </button>
  );
}

export function DeckForm({ action, initial, submitLabel = 'Salvar' }: DeckFormProps) {
  const [state, formAction] = useFormState(action, { ok: false } as FormState);

  return (
    <form action={formAction} className="flex max-w-md flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Nome
        <input
          name="name"
          defaultValue={initial?.name ?? ''}
          required
          maxLength={60}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
        />
        {state.fieldErrors?.name && (
          <span className="text-xs text-red-400">{state.fieldErrors.name[0]}</span>
        )}
      </label>

      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Descrição (opcional)
        <textarea
          name="description"
          defaultValue={initial?.description ?? ''}
          maxLength={200}
          rows={2}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
        />
      </label>

      <fieldset className="flex flex-col gap-1 text-sm text-ink-300">
        <legend className="mb-1">Cor</legend>
        <div className="flex gap-2">
          {COLORS.map((c) => (
            <label key={c} className="cursor-pointer">
              <input
                type="radio"
                name="color"
                value={c}
                defaultChecked={(initial?.color ?? '#1c7ed6') === c}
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

      <div className="grid grid-cols-2 gap-4">
        <label className="flex flex-col gap-1 text-sm text-ink-300">
          Novos/dia
          <input
            type="number"
            name="newPerDay"
            min={0}
            max={9999}
            defaultValue={initial?.newPerDay ?? 20}
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
          {state.fieldErrors?.newPerDay && (
            <span className="text-xs text-red-400">{state.fieldErrors.newPerDay[0]}</span>
          )}
        </label>

        <label className="flex flex-col gap-1 text-sm text-ink-300">
          Revisões/dia
          <input
            type="number"
            name="reviewsPerDay"
            min={0}
            max={9999}
            defaultValue={initial?.reviewsPerDay ?? 200}
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
          {state.fieldErrors?.reviewsPerDay && (
            <span className="text-xs text-red-400">{state.fieldErrors.reviewsPerDay[0]}</span>
          )}
        </label>
      </div>
      <p className="text-xs text-ink-400">Use 0 para ilimitado.</p>

      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Limite de lapses (leech)
        <input
          type="number"
          name="leechThreshold"
          min={1}
          max={99}
          defaultValue={initial?.leechThreshold ?? 8}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
        />
        <span className="text-xs text-ink-400">
          Cards que erram este nº de vezes são marcados como “leech” (sem suspensão).
        </span>
        {state.fieldErrors?.leechThreshold && (
          <span className="text-xs text-red-400">{state.fieldErrors.leechThreshold[0]}</span>
        )}
      </label>

      {state.error && <p className="text-sm text-red-400">{state.error}</p>}

      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Agendador
        <select
          name="scheduler"
          defaultValue={initial?.scheduler ?? 'sm2'}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
        >
          <option value="sm2">SM-2</option>
          <option value="fsrs">FSRS</option>
        </select>
        <span className="text-xs text-ink-400">
          SM-2 é o clássico; FSRS adapta intervalos à sua retenção.
        </span>
      </label>

      <div>
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}
