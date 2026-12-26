import Link from 'next/link';
import { DeckForm } from '@/components/study/DeckForm';
import { createDeck } from '../../decks/actions';

export default function NewDeckPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href="/study" className="text-sm text-ink-400 hover:text-ink-100">
          ← Estudo
        </Link>
        <h1 className="text-xl font-semibold">Novo deck</h1>
      </div>
      <DeckForm action={createDeck} submitLabel="Criar deck" />
    </div>
  );
}
