import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { DeckForm } from '@/components/study/DeckForm';
import { updateDeck } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function EditDeckPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  const deck = await prisma.deck.findFirst({ where: { id: params.id, userId } });
  if (!deck) notFound();

  const boundAction = updateDeck.bind(null, deck.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href={`/study/decks/${deck.id}`} className="text-sm text-ink-400 hover:text-ink-100">
          ← {deck.name}
        </Link>
        <h1 className="text-xl font-semibold">Editar deck</h1>
      </div>
      <DeckForm
        action={boundAction}
        initial={{
          name: deck.name,
          description: deck.description,
          color: deck.color,
          newPerDay: deck.newPerDay,
          reviewsPerDay: deck.reviewsPerDay,
          leechThreshold: deck.leechThreshold,
          scheduler: deck.scheduler === 'fsrs' ? 'fsrs' : 'sm2',
        }}
        submitLabel="Salvar deck"
      />
    </div>
  );
}
