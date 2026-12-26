import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { CardForm } from '@/components/study/CardForm';
import { createNote } from '../../../../cards/actions';

export const dynamic = 'force-dynamic';

export default async function NewCardPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  const deck = await prisma.deck.findFirst({ where: { id: params.id, userId } });
  if (!deck) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href={`/study/decks/${deck.id}`} className="text-sm text-ink-400 hover:text-ink-100">
          ← {deck.name}
        </Link>
        <h1 className="text-xl font-semibold">Novo cartão</h1>
      </div>
      <CardForm deckId={deck.id} action={createNote} submitLabel="Criar cartão" />
    </div>
  );
}
