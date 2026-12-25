'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { habitCreateSchema, habitUpdateSchema } from '@/lib/schemas';

export interface FormState {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function extractInput(formData: FormData) {
  return {
    name: formData.get('name'),
    color: formData.get('color') ?? undefined,
    icon: formData.get('icon') ?? undefined,
    targetFrequency: formData.get('targetFrequency') ?? undefined,
    dailyTarget: formData.get('dailyTarget') ?? undefined,
  };
}

export async function createHabit(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = habitCreateSchema.safeParse(extractInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  await prisma.habit.create({
    data: {
      userId,
      name: parsed.data.name,
      color: parsed.data.color,
      icon: parsed.data.icon,
      targetFrequency: parsed.data.targetFrequency,
      dailyTarget: parsed.data.dailyTarget,
    },
  });

  revalidatePath('/habits');
  redirect('/habits');
}

export async function updateHabit(
  habitId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = habitUpdateSchema.safeParse(extractInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  const result = await prisma.habit.updateMany({
    where: { id: habitId, userId },
    data: {
      ...(parsed.data.name !== undefined && { name: parsed.data.name }),
      ...(parsed.data.color !== undefined && { color: parsed.data.color }),
      ...(parsed.data.icon !== undefined && { icon: parsed.data.icon }),
      ...(parsed.data.targetFrequency !== undefined && {
        targetFrequency: parsed.data.targetFrequency,
      }),
      ...(parsed.data.dailyTarget !== undefined && { dailyTarget: parsed.data.dailyTarget }),
    },
  });

  if (result.count === 0) {
    return { ok: false, error: 'Hábito não encontrado' };
  }

  revalidatePath('/habits');
  revalidatePath(`/habits/${habitId}`);
  redirect('/habits');
}

export async function setArchived(habitId: string, archived: boolean): Promise<void> {
  const userId = await getCurrentUserId();
  await prisma.habit.updateMany({
    where: { id: habitId, userId },
    data: { archivedAt: archived ? new Date() : null },
  });
  revalidatePath('/habits');
  revalidatePath('/dashboard');
}

export async function deleteHabit(habitId: string): Promise<void> {
  const userId = await getCurrentUserId();
  await prisma.habit.deleteMany({ where: { id: habitId, userId } });
  revalidatePath('/habits');
  revalidatePath('/dashboard');
}
