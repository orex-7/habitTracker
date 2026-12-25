'use client';

import { useFormState, useFormStatus } from 'react-dom';
import Link from 'next/link';
import { useState } from 'react';
import { loginAction, registerAction, type AuthFormState } from './actions';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="w-full rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4 disabled:opacity-50"
    >
      {pending ? 'Aguarde…' : label}
    </button>
  );
}

export function AuthForm() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const action = mode === 'login' ? loginAction : registerAction;
  const [state, formAction] = useFormState<AuthFormState, FormData>(action, {});

  return (
    <div className="w-full max-w-sm rounded-lg border border-ink-700 bg-ink-850 p-6 shadow-sm">
      <h1 className="mb-1 text-xl font-semibold">
        {mode === 'login' ? 'Entrar' : 'Criar conta'}
      </h1>
      <p className="mb-4 text-sm text-ink-400">Heatmap de Hábitos</p>

      <form action={formAction} className="flex flex-col gap-3">
        {mode === 'register' && (
          <label className="flex flex-col gap-1 text-sm text-ink-300">
            Nome (opcional)
            <input
              name="name"
              maxLength={60}
              className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
            />
          </label>
        )}
        <label className="flex flex-col gap-1 text-sm text-ink-300">
          E-mail
          <input
            name="email"
            type="email"
            required
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-ink-300">
          Senha
          <input
            name="password"
            type="password"
            required
            minLength={8}
            className="rounded border border-ink-600 bg-ink-800 text-ink-100 placeholder:text-ink-400 px-3 py-2"
          />
        </label>

        {state.error && <p className="text-sm text-red-400">{state.error}</p>}

        <Submit label={mode === 'login' ? 'Entrar' : 'Criar conta'} />
      </form>

      <button
        type="button"
        onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
        className="mt-4 w-full text-center text-sm text-ink-400 hover:text-ink-100"
      >
        {mode === 'login' ? 'Não tem conta? Criar' : 'Já tem conta? Entrar'}
      </button>

      <p className="mt-4 text-center text-xs text-ink-400">
        Demo: demo@habitos.dev / demo12345 · <Link href="/" className="underline">voltar</Link>
      </p>
    </div>
  );
}
