'use client';

import { useEffect, useState } from 'react';
import { localDayKey } from '@/lib/dates';

/**
 * Retorna a chave do dia local (yyyy-MM-dd) do navegador do usuário.
 * Calculado no cliente para respeitar o fuso do usuário (o servidor pode
 * estar em UTC, o que deslocaria o "dia" durante a noite/madrugada).
 * Retorna null no primeiro render SSR para evitar mismatch de hidratação.
 */
export function useToday(): string | null {
  const [today, setToday] = useState<string | null>(null);

  useEffect(() => {
    setToday(localDayKey(new Date()));
  }, []);

  return today;
}
