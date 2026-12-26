'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { submitReview, undoLastReview } from '@/app/(app)/study/review/actions';
import type { StudyQueueItem } from '@/lib/decks';
import type { Rating } from '@/lib/srs';

/** Item da fila local; `relearnAt` (epoch ms) marca o retorno previsto em learning. */
type QueueItem = StudyQueueItem & { relearnAt?: number };

/** Snapshot completo da sessão antes de uma avaliação, para o desfazer. */
interface UndoEntry {
  cardId: string;
  queue: QueueItem[];
  index: number;
  tally: Record<Rating, number>;
  repeats: number;
}

interface ReviewSessionProps {
  /** Fila inicial montada no servidor. */
  initialQueue: StudyQueueItem[];
  /**
   * Chave do dia da sessão (yyyy-MM-dd), calculada no servidor na mesma base
   * usada para gravar `dueDate`/`ReviewLog.day`. Comparar contra ela — e não
   * contra o "hoje" do navegador — evita divergência de fuso no re-queue.
   */
  sessionDay: string;
  /** Novos ainda disponíveis hoje, somando os limites por deck (0 = nenhum limite restante). */
  remainingNew?: number;
  /** Revisões ainda disponíveis hoje (idem). */
  remainingReviews?: number;
}

const RATING_BUTTONS: { rating: Rating; label: string; key: string; className: string }[] = [
  { rating: 'again', label: 'Again', key: '1', className: 'border-red-800 text-red-300 hover:bg-red-950' },
  { rating: 'hard', label: 'Hard', key: '2', className: 'border-orange-800 text-orange-300 hover:bg-orange-950' },
  { rating: 'good', label: 'Good', key: '3', className: 'border-heat-1 text-heat-4 hover:bg-ink-800' },
  { rating: 'easy', label: 'Easy', key: '4', className: 'border-sky-800 text-sky-300 hover:bg-sky-950' },
];

export function ReviewSession({
  initialQueue,
  sessionDay,
  remainingNew,
  remainingReviews,
}: ReviewSessionProps) {
  const [queue, setQueue] = useState<QueueItem[]>(initialQueue);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [tally, setTally] = useState<Record<Rating, number>>(
    { again: 0, hard: 0, good: 0, easy: 0 },
  );
  // Quantas vezes um cartão voltou à fila no mesmo dia (estado learning/again).
  const [repeats, setRepeats] = useState(0);
  // Pilha de snapshots para desfazer a última avaliação (como Ctrl+Z do Anki).
  const [history, setHistory] = useState<UndoEntry[]>([]);
  const undoingRef = useRef(false);

  const current = queue[index] ?? null;
  const finished = queue.length > 0 && index >= queue.length;

  const undo = useCallback(() => {
    if (history.length === 0 || undoingRef.current || pending) return;
    const entry = history[history.length - 1]!;
    undoingRef.current = true;
    setError(null);

    startTransition(async () => {
      const res = await undoLastReview({ cardId: entry.cardId });
      if (!res.ok) {
        setError(res.error ?? 'Falha ao desfazer');
        undoingRef.current = false;
        return;
      }
      // Restaura a sessão ao instante exato anterior à avaliação.
      setQueue(entry.queue);
      setIndex(entry.index);
      setTally(entry.tally);
      setRepeats(entry.repeats);
      setRevealed(true);
      setHistory((h) => h.slice(0, -1));
      undoingRef.current = false;
    });
  }, [history, pending]);

  const rate = useCallback(
    (rating: Rating) => {
      if (!current || pending) return;
      setError(null);

      // Snapshot do estado atual (antes de avaliar) para permitir o desfazer.
      const snapshot: UndoEntry = {
        cardId: current.id,
        queue,
        index,
        tally,
        repeats,
      };

      startTransition(async () => {
        const res = await submitReview({ cardId: current.id, rating });
        if (!res.ok) {
          setError(res.error ?? 'Falha ao registrar');
          return;
        }

        setHistory((h) => [...h, snapshot]);
        setTally((prev) => ({ ...prev, [rating]: prev[rating] + 1 }));
        setRevealed(false);

        // Learning: o servidor devolve o timestamp exato de retorno (nextLearningAt);
        // re-enfileiramos localmente (sem polling) com o badge do tempo.
        if (res.state === 'learning' && res.nextLearningAt) {
          const relearnAt = Date.parse(res.nextLearningAt);
          setQueue((prev) => [...prev, { ...current, state: 'learning', relearnAt }]);
          setRepeats((r) => r + 1);
        } else if (res.nextDue === sessionDay) {
          // Fallback: vencimento no mesmo dia (ex.: review sem timestamp).
          setQueue((prev) => [...prev, { ...current, state: res.state ?? current.state }]);
          setRepeats((r) => r + 1);
        }
        setIndex((i) => i + 1);
      });
    },
    [current, pending, sessionDay, queue, index, tally, repeats],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        window.location.href = '/study';
        return;
      }
      // Desfazer funciona em qualquer ponto da sessão (inclusive ao terminar).
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && history.length > 0) {
        e.preventDefault();
        undo();
        return;
      }
      if (!current) return;

      if (!revealed) {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          setRevealed(true);
        }
        return;
      }

      const map: Record<string, Rating> = {
        '1': 'again',
        '2': 'hard',
        '3': 'good',
        '4': 'easy',
        a: 'again',
        h: 'hard',
        g: 'good',
        e: 'easy',
      };
      const rating = map[e.key.toLowerCase()];
      if (rating) {
        e.preventDefault();
        rate(rating);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, revealed, rate, undo, history.length]);

  const totalSeen = useMemo(
    () => tally.again + tally.hard + tally.good + tally.easy,
    [tally],
  );

  if (initialQueue.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-ink-600 p-8 text-center text-ink-400">
        <p className="text-lg text-ink-100">Nada para estudar hoje.</p>
        <p className="mt-1 text-sm">Nenhum cartão vencido. Volte amanhã.</p>
        <Link
          href="/study"
          className="mt-4 inline-block rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"
        >
          ← Decks
        </Link>
      </div>
    );
  }

  if (finished) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-ink-700 bg-ink-850 p-8 text-center">
        <h2 className="text-lg font-semibold text-ink-100">Sessão concluída</h2>
        <p className="text-sm text-ink-400">
          {totalSeen} avaliações registradas
          {repeats > 0 && ` · ${repeats} repetição${repeats > 1 ? 'ões' : ''} no mesmo dia`}.
        </p>
        <ul className="flex flex-wrap justify-center gap-3 text-sm">
          {RATING_BUTTONS.map(({ rating, label }) => (
            <li key={rating} className="rounded border border-ink-600 px-3 py-1 text-ink-300">
              {label}: <span className="font-semibold text-ink-100">{tally[rating]}</span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={undo}
              disabled={pending}
              className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800 disabled:opacity-50"
            >
              Desfazer
            </button>
          )}
          <Link
            href="/study"
            className="rounded border border-ink-600 px-3 py-2 text-sm text-ink-100 hover:bg-ink-800"
          >
            ← Decks
          </Link>
          <Link
            href="/study/review"
            className="rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
          >
            Recarregar fila
          </Link>
        </div>
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="flex flex-col gap-4">
      {(remainingNew !== undefined || remainingReviews !== undefined) &&
        ((remainingNew ?? 0) > 0 || (remainingReviews ?? 0) > 0) && (
          <p className="text-xs text-ink-400">
            {(remainingNew ?? 0) > 0 && `Novos restantes hoje: ${remainingNew}`}
            {(remainingNew ?? 0) > 0 && (remainingReviews ?? 0) > 0 && ' · '}
            {(remainingReviews ?? 0) > 0 && `Revisões restantes hoje: ${remainingReviews}`}
          </p>
        )}
      <div className="flex items-center justify-between text-xs text-ink-400">
        <span className="flex items-center gap-2">
          <span
            aria-hidden
            className="inline-block h-3 w-3 rounded-full"
            style={{ backgroundColor: current.deckColor }}
          />
          {current.deckName}
        </span>
        <span className="flex items-center gap-3">
          {history.length > 0 && (
            <button
              type="button"
              onClick={undo}
              disabled={pending}
              className="rounded border border-ink-600 px-2 py-0.5 text-ink-300 hover:bg-ink-800 disabled:opacity-50"
              title="Desfazer (Ctrl+Z)"
            >
              Desfazer
            </button>
          )}
          <span>
            {index + 1} / {queue.length} ·{' '}
            {current.state === 'new'
              ? 'novo'
              : current.state === 'learning'
                ? 'aprendendo'
                : 'revisão'}
            {current.relearnAt && current.relearnAt > Date.now() && (
              <span className="ml-1 rounded bg-ink-800 px-1.5 py-0.5 text-ink-300">
                volta em ~{Math.max(1, Math.round((current.relearnAt - Date.now()) / 60_000))}min
              </span>
            )}
            {repeats > 0 && ` · ${repeats} repetido${repeats > 1 ? 's' : ''} hoje`}
            {current.isLeech && (
              <span
                className="ml-1 rounded bg-red-950 px-1.5 py-0.5 text-red-300"
                title="Este cartão errou muitas vezes — considere reformulá-lo"
              >
                Leech
              </span>
            )}
          </span>
        </span>
      </div>

      <div className="flex min-h-[16rem] flex-col justify-center gap-6 rounded-lg border border-ink-700 bg-ink-850 p-6">
        <p className="whitespace-pre-wrap text-xl text-ink-100">{current.front}</p>

        {revealed ? (
          <>
            <hr className="border-ink-700" />
            <p className="whitespace-pre-wrap text-lg text-ink-300">{current.back}</p>
          </>
        ) : (
          <p className="text-sm text-ink-400">Pressione Espaço para mostrar a resposta.</p>
        )}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {!revealed ? (
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="rounded bg-heat-3 px-4 py-3 text-sm font-medium text-ink-950 hover:bg-heat-4"
        >
          Mostrar resposta
        </button>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {RATING_BUTTONS.map(({ rating, label, key, className }) => (
            <button
              key={rating}
              type="button"
              disabled={pending}
              onClick={() => rate(rating)}
              className={`rounded border bg-ink-850 px-3 py-3 text-sm font-medium transition disabled:opacity-50 ${className}`}
            >
              {label}
              <span className="mt-1 block text-xs text-ink-400">{key}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
