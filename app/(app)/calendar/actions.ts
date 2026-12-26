'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { eventUpsertSchema, eventToggleDoneSchema } from '@/lib/schemas';
import { localDayToDate, todayKey } from '@/lib/dates';

export interface EventActionResult {
  ok: boolean;
  error?: string;
  id?: string;
}

/** Verifica se o evento pertence ao usuário; se não, retorna null. */
async function ownedEventId(eventId: string, userId: string): Promise<string | null> {
  const event = await prisma.scheduledEvent.findFirst({
    where: { id: eventId, userId },
    select: { id: true },
  });
  return event?.id ?? null;
}

/** Verifica se o deck pertence ao usuário; se não, retorna false. */
async function ownedDeckId(deckId: string, userId: string): Promise<string | null> {
  const deck = await prisma.deck.findFirst({
    where: { id: deckId, userId },
    select: { id: true },
  });
  return deck?.id ?? null;
}

/** Normaliza os campos do schema para o formato persistido. */
function toData(input: ReturnType<typeof eventUpsertSchema.parse>) {
  return {
    title: input.title,
    description: input.description ?? null,
    color: input.color,
    startDate: localDayToDate(input.startDate),
    startMinutes: input.startMinutes ?? null,
    endMinutes: input.endMinutes ?? null,
    frequency: input.frequency,
    repeatUntil: input.repeatUntil ? localDayToDate(input.repeatUntil) : null,
    kind: input.kind,
    // Só blocos de estudo podem referenciar um deck.
    deckId: input.kind === 'study' ? (input.deckId ?? null) : null,
  };
}

/** Cria um evento livre ou bloco de estudo (independente dos hábitos). */
export async function createEvent(input: unknown): Promise<EventActionResult> {
  const parsed = eventUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();

  if (parsed.data.deckId && parsed.data.kind === 'study') {
    const owned = await ownedDeckId(parsed.data.deckId, userId);
    if (!owned) return { ok: false, error: 'Deck não encontrado' };
  }

  const event = await prisma.scheduledEvent.create({
    data: { userId, ...toData(parsed.data) },
    select: { id: true },
  });

  revalidatePath('/calendar');
  return { ok: true, id: event.id };
}

/** Atualiza um evento existente (altera toda a série). */
export async function updateEvent(id: string, input: unknown): Promise<EventActionResult> {
  const parsed = eventUpsertSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();
  const owned = await ownedEventId(id, userId);
  if (!owned) {
    return { ok: false, error: 'Evento não encontrado' };
  }

  if (parsed.data.deckId && parsed.data.kind === 'study') {
    const ownedDeck = await ownedDeckId(parsed.data.deckId, userId);
    if (!ownedDeck) return { ok: false, error: 'Deck não encontrado' };
  }

  await prisma.scheduledEvent.updateMany({
    where: { id: owned, userId },
    data: toData(parsed.data),
  });

  revalidatePath('/calendar');
  return { ok: true, id: owned };
}

/** Marca/desmarca um bloco de estudo como concluído (hoje, dia local). */
export async function setEventDone(id: string, done: boolean): Promise<EventActionResult> {
  const parsed = eventToggleDoneSchema.safeParse({ id, done });
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();
  const owned = await ownedEventId(parsed.data.id, userId);
  if (!owned) {
    return { ok: false, error: 'Evento não encontrado' };
  }

  const result = await prisma.scheduledEvent.updateMany({
    where: { id: owned, userId, kind: 'study' },
    data: { doneAt: parsed.data.done ? localDayToDate(todayKey()) : null },
  });
  if (result.count === 0) {
    return { ok: false, error: 'Evento não é um bloco de estudo' };
  }

  revalidatePath('/calendar');
  return { ok: true, id: owned };
}

/** Remove um evento (toda a série). */
export async function deleteEvent(id: string): Promise<EventActionResult> {
  const userId = await getCurrentUserId();
  const result = await prisma.scheduledEvent.deleteMany({ where: { id, userId } });
  if (result.count === 0) {
    return { ok: false, error: 'Evento não encontrado' };
  }

  revalidatePath('/calendar');
  return { ok: true };
}
