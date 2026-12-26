import Link from 'next/link';
import { getCurrentUserId } from '@/lib/auth';
import { todayKey } from '@/lib/dates';
import { getStudyQueue } from '@/lib/decks';
import { ReviewSession } from '@/components/study/ReviewSession';

export const dynamic = 'force-dynamic';

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: { deck?: string };
}) {
  const userId = await getCurrentUserId();
  // A fila e o subseqüente dia de vencimento usam a mesma base de dia (UTC),
  // evitando divergência entre o "hoje" do servidor e o do navegador.
  const day = todayKey();

  // Filtro opcional por deck (?deck=<id>); validado por ownership em getStudyQueue.
  const deckId = searchParams.deck;
  const { items, remainingNew, remainingReviews } = await getStudyQueue(userId, day, deckId);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href="/study" className="text-sm text-ink-400 hover:text-ink-100">
          ← Estudo
        </Link>
        <h1 className="text-xl font-semibold">Sessão de estudo</h1>
      </div>
      <ReviewSession
        initialQueue={items}
        sessionDay={day}
        remainingNew={remainingNew}
        remainingReviews={remainingReviews}
      />
    </div>
  );
}
