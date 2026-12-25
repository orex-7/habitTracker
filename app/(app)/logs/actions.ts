'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { logUpsertSchema } from '@/lib/schemas';
import { localDayToDate } from '@/lib/dates';

export interface LogActionResult {
  ok: boolean;
  error?: string;
}

/** Verifica se o hábito pertence ao usuário; se não, retorna null. */
async function ownedHabitId(habitId: string, userId: string): Promise<string | null> {
  const habit = await prisma.habit.findFirst({
    where: { id: habitId, userId },
    select: { id: true },
  });
  return habit?.id ?? null;
}

/**
 * Cria ou atualiza o log de um hábito em um dia (upsert por habitId+date).
 * Valor 0 remove o registro (dia "desmarcado").
 */
export async function upsertLog(input: unknown): Promise<LogActionResult> {
  const parsed = logUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();
  const ownedId = await ownedHabitId(parsed.data.habitId, userId);
  if (!ownedId) {
    return { ok: false, error: 'Hábito não encontrado' };
  }

  const date = localDayToDate(parsed.data.date);
  const note = parsed.data.note ?? null;

  if (parsed.data.value <= 0) {
    await prisma.habitLog.deleteMany({ where: { habitId: ownedId, date } });
  } else {
    await prisma.habitLog.upsert({
      where: { habitId_date: { habitId: ownedId, date } },
      update: { value: parsed.data.value, note },
      create: { habitId: ownedId, date, value: parsed.data.value, note },
    });
  }

  revalidatePath(`/habits/${ownedId}`);
  revalidatePath('/dashboard');
  return { ok: true };
}

/** Remove o log de um dia. */
export async function deleteLog(habitId: string, day: string): Promise<LogActionResult> {
  const userId = await getCurrentUserId();
  const ownedId = await ownedHabitId(habitId, userId);
  if (!ownedId) {
    return { ok: false, error: 'Hábito não encontrado' };
  }

  await prisma.habitLog.deleteMany({ where: { habitId: ownedId, date: localDayToDate(day) } });
  revalidatePath(`/habits/${ownedId}`);
  revalidatePath('/dashboard');
  return { ok: true };
}
