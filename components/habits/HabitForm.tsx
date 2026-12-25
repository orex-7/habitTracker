'use client';

import { useFormState, useFormStatus } from 'react-dom';
import { HABIT_FREQUENCIES, type HabitFrequency } from '@/lib/schemas';
import type { FormState } from '@/app/(app)/habits/actions';

const FREQUENCY_LABELS: Record<HabitFrequency, string> = {
  daily: 'Todos os dias',
  weekly3: '3x por semana',
  weekly: '1x por semana',
};

const COLORS = ['#239a3b', '#1c7ed6', '#9c36b5', '#e8590c', '#e03131', '#0ca678'];

export interface HabitFormValues {
  name?: string;
  color?: string;
  icon?: string | null;
  targetFrequency?: string;
  dailyTarget?: number;
}

interface HabitFormProps {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: HabitFormValues;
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

export function HabitForm({ action, initial, submitLabel = 'Salvar' }: HabitFormProps) {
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
        Ícone (emoji, opcional)
        <input
          name="icon"
          defaultValue={initial?.icon ?? ''}
          maxLength={4}
          placeholder="📚"
          className="w-24 rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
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
                defaultChecked={(initial?.color ?? '#239a3b') === c}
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
        Frequência
        <select
          name="targetFrequency"
          defaultValue={initial?.targetFrequency ?? 'daily'}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
        >
          {HABIT_FREQUENCIES.map((f) => (
            <option key={f} value={f}>
              {FREQUENCY_LABELS[f]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Meta diária (ex.: minutos, copos, vezes)
        <input
          name="dailyTarget"
          type="number"
          min={1}
          max={100}
          defaultValue={initial?.dailyTarget ?? 1}
          className="w-32 rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
        />
      </label>

      {state.error && <p className="text-sm text-red-400">{state.error}</p>}

      <div>
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}
