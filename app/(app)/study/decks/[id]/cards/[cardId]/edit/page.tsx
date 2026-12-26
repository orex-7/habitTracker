import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { CardForm, type CardFormValues } from '@/components/study/CardForm';
import { updateNote } from '@/app/(app)/study/cards/actions';
import type { NoteTypeValue } from '@/lib/schemas';

export const dynamic = 'force-dynamic';

export default async function EditCardPage({
  params,
}: {
  params: { id: string; cardId: string };
}) {
  const userId = await getCurrentUserId();
  const card = await prisma.card.findFirst({
    where: { id: params.cardId, deck: { id: params.id, userId } },
    include: { note: true },
  });
  if (!card) notFound();

  const fields = (card.note.fields ?? {}) as Record<string, unknown>;
  const initial: CardFormValues = {
    type: card.note.type as NoteTypeValue,
    front: typeof fields.front === 'string' ? fields.front : card.front,
    back: typeof fields.back === 'string' ? fields.back : card.back,
    text: typeof fields.text === 'string' ? fields.text : undefined,
  };

  const boundAction = updateNote.bind(null, card.noteId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href={`/study/decks/${card.deckId}`} className="text-sm text-ink-400 hover:text-ink-100">
          ← Voltar
        </Link>
        <h1 className="text-xl font-semibold">Editar cartão</h1>
      </div>
      <CardForm
        deckId={card.deckId}
        action={boundAction}
        initial={initial}
        submitLabel="Salvar cartão"
      />
    </div>
  );
}
