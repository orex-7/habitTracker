'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { cardCreateSchema, cardUpdateSchema, noteUpsertSchema } from '@/lib/schemas';
import { fromDayKey, todayKey } from '@/lib/dates';
import { generateCards, type NoteFields } from '@/lib/notes';

export interface FormState {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string[]>;
}

/** Confirma que o deck pertence ao usuário; retorna o id ou null. */
async function ownedDeckId(deckId: string, userId: string): Promise<string | null> {
  const deck = await prisma.deck.findFirst({
    where: { id: deckId, userId },
    select: { id: true },
  });
  return deck?.id ?? null;
}

/** Confirma que o card pertence a um deck do usuário; retorna o card ou null. */
async function ownedCard(cardId: string, userId: string) {
  return prisma.card.findFirst({
    where: { id: cardId, deck: { userId } },
    select: { id: true, deckId: true },
  });
}

/** Confirma que a nota pertence a um deck do usuário; retorna a note ou null. */
async function ownedNote(noteId: string, userId: string) {
  return prisma.note.findFirst({
    where: { id: noteId, deck: { userId } },
    select: { id: true, deckId: true },
  });
}

/** Monta o objeto `fields` (Json) a partir do tipo e dos campos do form. */
function buildFields(data: {
  type: string;
  front?: string;
  back?: string;
  text?: string;
}): NoteFields {
  if (data.type === 'cloze') {
    return { text: data.text ?? '' };
  }
  return { front: data.front ?? '', back: data.back ?? '' };
}

function extractNoteInput(formData: FormData) {
  return {
    deckId: formData.get('deckId'),
    type: formData.get('type') ?? 'basic',
    front: formData.get('front') ?? undefined,
    back: formData.get('back') ?? undefined,
    text: formData.get('text') ?? undefined,
  };
}

/**
 * Cria uma Nota e, na mesma transação, os Cards gerados por `generateCards`.
 * Escopado por ownership do deck. Redireciona para o deck.
 */
export async function createNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = noteUpsertSchema.safeParse(extractNoteInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  const ownedDeck = await ownedDeckId(parsed.data.deckId, userId);
  if (!ownedDeck) {
    return { ok: false, error: 'Deck não encontrado' };
  }

  const fields = buildFields(parsed.data);
  const generated = generateCards({ type: parsed.data.type, fields });
  const dueDate = fromDayKey(todayKey());

  await prisma.$transaction(async (tx) => {
    const note = await tx.note.create({
      data: { deckId: ownedDeck, type: parsed.data.type, fields },
    });
    await tx.card.createMany({
      data: generated.map((g) => ({
        deckId: ownedDeck,
        noteId: note.id,
        ordinal: g.ordinal,
        front: g.front,
        back: g.back,
        state: 'new',
        dueDate,
      })),
    });
  });

  revalidatePath('/study');
  revalidatePath(`/study/decks/${ownedDeck}`);
  redirect(`/study/decks/${ownedDeck}`);
}

/**
 * Atualiza os campos de uma Nota e regenera os Cards por `ordinal`:
 * preserva o estado SRS dos cards cujo ordinal continua existindo, cria os
 * novos ordinais e remove os que deixaram de existir.
 */
export async function updateNote(
  noteId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const owned = await ownedNote(noteId, await getCurrentUserId());
  if (!owned) {
    return { ok: false, error: 'Nota não encontrada' };
  }

  const parsed = noteUpsertSchema.safeParse({
    deckId: owned.deckId,
    type: formData.get('type') ?? undefined,
    front: formData.get('front') ?? undefined,
    back: formData.get('back') ?? undefined,
    text: formData.get('text') ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const fields = buildFields(parsed.data);
  const generated = generateCards({ type: parsed.data.type, fields });
  const dueDate = fromDayKey(todayKey());

  await prisma.$transaction(async (tx) => {
    await tx.note.update({
      where: { id: noteId },
      data: { type: parsed.data.type, fields },
    });

    const existing = await tx.card.findMany({
      where: { noteId },
      select: { id: true, ordinal: true },
    });
    const existingByOrdinal = new Map(existing.map((c) => [c.ordinal, c.id]));
    const nextOrdinals = new Set(generated.map((g) => g.ordinal));

    for (const g of generated) {
      const cardId = existingByOrdinal.get(g.ordinal);
      if (cardId) {
        // Preserva o estado SRS; atualiza só o snapshot renderizado.
        await tx.card.update({
          where: { id: cardId },
          data: { front: g.front, back: g.back },
        });
      } else {
        await tx.card.create({
          data: {
            deckId: owned.deckId,
            noteId,
            ordinal: g.ordinal,
            front: g.front,
            back: g.back,
            state: 'new',
            dueDate,
          },
        });
      }
    }

    const removed = existing.filter((c) => !nextOrdinals.has(c.ordinal)).map((c) => c.id);
    if (removed.length) {
      await tx.card.deleteMany({ where: { id: { in: removed } } });
    }
  });

  revalidatePath('/study');
  revalidatePath(`/study/decks/${owned.deckId}`);
  redirect(`/study/decks/${owned.deckId}`);
}

/** Remove uma Nota (cascade nos Cards e seus ReviewLog). */
export async function deleteNote(noteId: string): Promise<void> {
  const owned = await ownedNote(noteId, await getCurrentUserId());
  if (!owned) return;
  await prisma.note.delete({ where: { id: noteId } });
  revalidatePath('/study');
  revalidatePath(`/study/decks/${owned.deckId}`);
}

// ---------------------------------------------------------------------------
// Atalhos compatíveis: criam/atualizam uma Nota `basic` (1 card).
// ---------------------------------------------------------------------------

function extractInput(formData: FormData) {
  return {
    deckId: formData.get('deckId'),
    front: formData.get('front'),
    back: formData.get('back'),
  };
}

export async function createCard(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = cardCreateSchema.safeParse(extractInput(formData));
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const userId = await getCurrentUserId();
  const ownedDeck = await ownedDeckId(parsed.data.deckId, userId);
  if (!ownedDeck) {
    return { ok: false, error: 'Deck não encontrado' };
  }

  const dueDate = fromDayKey(todayKey());
  const fields: NoteFields = { front: parsed.data.front, back: parsed.data.back };
  const generated = generateCards({ type: 'basic', fields });

  await prisma.$transaction(async (tx) => {
    const note = await tx.note.create({
      data: { deckId: ownedDeck, type: 'basic', fields },
    });
    await tx.card.createMany({
      data: generated.map((g) => ({
        deckId: ownedDeck,
        noteId: note.id,
        ordinal: g.ordinal,
        front: g.front,
        back: g.back,
        state: 'new',
        dueDate,
      })),
    });
  });

  revalidatePath('/study');
  revalidatePath(`/study/decks/${ownedDeck}`);
  redirect(`/study/decks/${ownedDeck}`);
}

export async function updateCard(
  cardId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const owned = await ownedCard(cardId, await getCurrentUserId());
  if (!owned) {
    return { ok: false, error: 'Cartão não encontrado' };
  }

  const parsed = cardUpdateSchema.safeParse({
    deckId: owned.deckId,
    front: formData.get('front') ?? undefined,
    back: formData.get('back') ?? undefined,
  });
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos', fieldErrors: parsed.error.flatten().fieldErrors };
  }

  await prisma.$transaction(async (tx) => {
    await tx.card.update({
      where: { id: cardId },
      data: {
        ...(parsed.data.front !== undefined && { front: parsed.data.front }),
        ...(parsed.data.back !== undefined && { back: parsed.data.back }),
      },
    });
    // Mantém os campos da Note básica em sincronia com o snapshot do card.
    const card = await tx.card.findUnique({
      where: { id: cardId },
      select: { noteId: true, front: true, back: true, note: { select: { type: true } } },
    });
    if (card && card.note.type === 'basic') {
      await tx.note.update({
        where: { id: card.noteId },
        data: { fields: { front: card.front, back: card.back } satisfies NoteFields },
      });
    }
  });

  revalidatePath('/study');
  revalidatePath(`/study/decks/${owned.deckId}`);
  redirect(`/study/decks/${owned.deckId}`);
}

export async function deleteCard(cardId: string): Promise<void> {
  const owned = await ownedCard(cardId, await getCurrentUserId());
  if (!owned) return;
  await prisma.card.delete({ where: { id: cardId } });
  revalidatePath('/study');
  revalidatePath(`/study/decks/${owned.deckId}`);
}
