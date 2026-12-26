'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { deckCreateSchema, deckUpdateSchema } from '@/lib/schemas';

export interface FormState {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

function extractInput(formData: FormData) {
  return {
    name: formData.get('name'),
    description: formData.get('description') ?? undefined,
    color: formData.get('color') ?? undefined,
    newPerDay: formData.get('newPerDay') ?? undefined,
    reviewsPerDay: formData.get('reviewsPerDay') ?? undefined,
    leechThreshold: formData.get('leechThreshold') ?? undefined,
    scheduler: formData.get('scheduler') ?? undefined,
  };
}

export async function createDeck(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = deckCreateSchema.safeParse(extractInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  await prisma.deck.create({
    data: {
      userId,
      name: parsed.data.name,
      description: parsed.data.description,
      color: parsed.data.color,
      newPerDay: parsed.data.newPerDay,
      reviewsPerDay: parsed.data.reviewsPerDay,
      leechThreshold: parsed.data.leechThreshold,
      scheduler: parsed.data.scheduler,
    },
  });

  revalidatePath('/study');
  redirect('/study');
}

export async function updateDeck(
  deckId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = deckUpdateSchema.safeParse(extractInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  const result = await prisma.deck.updateMany({
    where: { id: deckId, userId },
    data: {
      ...(parsed.data.name !== undefined && { name: parsed.data.name }),
      ...(parsed.data.description !== undefined && { description: parsed.data.description }),
      ...(parsed.data.color !== undefined && { color: parsed.data.color }),
      ...(parsed.data.newPerDay !== undefined && { newPerDay: parsed.data.newPerDay }),
      ...(parsed.data.reviewsPerDay !== undefined && {
        reviewsPerDay: parsed.data.reviewsPerDay,
      }),
      ...(parsed.data.leechThreshold !== undefined && {
        leechThreshold: parsed.data.leechThreshold,
      }),
      ...(parsed.data.scheduler !== undefined && { scheduler: parsed.data.scheduler }),
    },
  });

  if (result.count === 0) {
    return { ok: false, error: 'Deck não encontrado' };
  }

  revalidatePath('/study');
  revalidatePath(`/study/decks/${deckId}`);
  redirect(`/study/decks/${deckId}`);
}

export async function setDeckArchived(deckId: string, archived: boolean): Promise<void> {
  const userId = await getCurrentUserId();
  await prisma.deck.updateMany({
    where: { id: deckId, userId },
    data: { archivedAt: archived ? new Date() : null },
  });
  revalidatePath('/study');
}

export async function deleteDeck(deckId: string): Promise<void> {
  const userId = await getCurrentUserId();
  await prisma.deck.deleteMany({ where: { id: deckId, userId } });
  revalidatePath('/study');
}
