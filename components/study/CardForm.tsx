'use client';

import { useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import type { FormState } from '@/app/(app)/study/cards/actions';
import type { NoteTypeValue } from '@/lib/schemas';

export interface CardFormValues {
  type?: NoteTypeValue;
  front?: string;
  back?: string;
  text?: string;
}

interface CardFormProps {
  deckId: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  initial?: CardFormValues;
  submitLabel?: string;
}

const TYPE_OPTIONS: { value: NoteTypeValue; label: string; hint: string }[] = [
  { value: 'basic', label: 'Básico', hint: '1 cartão: frente → verso' },
  { value: 'basic_reversed', label: 'Básico (invertido)', hint: '2 cartões: frente → verso e verso → frente' },
  { value: 'cloze', label: 'Ocultação (cloze)', hint: 'Um cartão por {{c1::grupo}}' },
];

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

export function CardForm({ deckId, action, initial, submitLabel = 'Salvar' }: CardFormProps) {
  const [state, formAction] = useFormState(action, { ok: false } as FormState);
  const [type, setType] = useState<NoteTypeValue>(initial?.type ?? 'basic');
  const textRef = useRef<HTMLTextAreaElement>(null);

  function insertCloze() {
    const el = textRef.current;
    if (!el) return;
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const selected = el.value.slice(start, end) || 'texto';
    // Próximo número de grupo disponível (honra grupos já existentes).
    const used = [...el.value.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1]));
    const next = used.length ? Math.max(...used) + 1 : 1;
    const snippet = `{{c${next}::${selected}}}`;
    const caret = start + snippet.length;
    el.value = el.value.slice(0, start) + snippet + el.value.slice(end);
    el.setSelectionRange(caret, caret);
    el.focus();
  }

  return (
    <form action={formAction} className="flex max-w-lg flex-col gap-4">
      <input type="hidden" name="deckId" value={deckId} />
      <input type="hidden" name="type" value={type} />

      <label className="flex flex-col gap-1 text-sm text-ink-300">
        Tipo
        <select
          value={type}
          onChange={(e) => setType(e.target.value as NoteTypeValue)}
          className="rounded border border-ink-600 bg-ink-800 text-ink-100 px-3 py-2"
        >
          {TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="text-xs text-ink-400">
          {TYPE_OPTIONS.find((o) => o.value === type)?.hint}
        </span>
      </label>

      {type === 'cloze' ? (
        <label className="flex flex-col gap-1 text-sm text-ink-300">
          Texto
          <textarea
            ref={textRef}
            name="text"
            defaultValue={initial?.text ?? ''}
            required
            maxLength={4000}
            rows={4}
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
          <span className="flex items-center gap-2">
            <button
              type="button"
              onClick={insertCloze}
              className="rounded border border-ink-600 px-2 py-1 text-xs text-ink-100 hover:bg-ink-800"
            >
              Inserir ocultação
            </button>
            <span className="text-xs text-ink-400">Selecione o texto e clique (gera {'{{cN::…}}'}).</span>
          </span>
          {state.fieldErrors?.text && (
            <span className="text-xs text-red-400">{state.fieldErrors.text[0]}</span>
          )}
        </label>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Frente
            <textarea
              name="front"
              defaultValue={initial?.front ?? ''}
              required
              maxLength={2000}
              rows={3}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
            />
            {state.fieldErrors?.front && (
              <span className="text-xs text-red-400">{state.fieldErrors.front[0]}</span>
            )}
          </label>

          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Verso
            <textarea
              name="back"
              defaultValue={initial?.back ?? ''}
              required
              maxLength={2000}
              rows={3}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
            />
            {state.fieldErrors?.back && (
              <span className="text-xs text-red-400">{state.fieldErrors.back[0]}</span>
            )}
          </label>
        </>
      )}

      {state.error && <p className="text-sm text-red-400">{state.error}</p>}

      <div>
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}
