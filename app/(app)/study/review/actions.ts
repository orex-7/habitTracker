'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { reviewSubmitSchema, reviewUndoSchema } from '@/lib/schemas';
import { todayKey, fromDayKey, toDayKey } from '@/lib/dates';
import { applyRating, computeDueDate, computeLearningDueAt, type CardState, type Scheduler, type SrsCard } from '@/lib/srs';

export interface ReviewActionResult {
  ok: boolean;
  error?: string;
  /** Próximo vencimento (yyyy-MM-dd). */
  nextDue?: string;
  state?: CardState;
  /** Vencimento por minuto (ISO) quando o card permanece em learning. */
  nextLearningAt?: string;
}

export interface UndoReviewResult {
  ok: boolean;
  error?: string;
  /** Estado restaurado do cartão (antes da avaliação desfeita). */
  state?: CardState;
  /** Vencimento restaurado (yyyy-MM-dd). */
  nextDue?: string;
  /** Vencimento por minuto restaurado (ISO), quando voltou a learning. */
  nextLearningAt?: string;
  /** Nome e cor do deck, para re-enfileirar o cartão na sessão local. */
  deckId?: string;
  deckName?: string;
  deckColor?: string;
  front?: string;
  back?: string;
}

/**
 * Registra a avaliação de um cartão: aplica o SM-2, atualiza o estado do card e
 * grava o ReviewLog numa transação. Escopado por ownership (deck.userId).
 */
export async function submitReview(input: unknown): Promise<ReviewActionResult> {
  const parsed = reviewSubmitSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();

  const card = await prisma.card.findFirst({
    where: { id: parsed.data.cardId, deck: { userId } },
    select: {
      id: true,
      state: true,
      interval: true,
      ease: true,
      reps: true,
      lapses: true,
      learningStep: true,
      stability: true,
      difficulty: true,
      lastReviewAt: true,
      deck: { select: { scheduler: true } },
    },
  });
  if (!card) {
    return { ok: false, error: 'Cartão não encontrado' };
  }

  const scheduler: Scheduler = card.deck.scheduler === 'fsrs' ? 'fsrs' : 'sm2';
  // Dias decorridos desde a última revisão (usado pelo FSRS na retrievability).
  const elapsedDays = card.lastReviewAt
    ? Math.max(0, (Date.now() - card.lastReviewAt.getTime()) / 86_400_000)
    : 0;

  const srsCard: SrsCard = {
    id: card.id,
    state: card.state as CardState,
    interval: card.interval,
    ease: card.ease,
    reps: card.reps,
    lapses: card.lapses,
    learningStep: card.learningStep,
    stability: card.stability,
    difficulty: card.difficulty,
  };

  const today = todayKey();
  const result = applyRating(srsCard, parsed.data.rating, { scheduler, elapsedDays });
  const dueDate = computeDueDate(today, result.dueInDays);
  const day = fromDayKey(today);

  // Enquanto em learning, o vencimento preciso é por minuto (timestamp UTC);
  // ao graduar para review, limpa o campo.
  const learningDueAt =
    result.card.state === 'learning'
      ? computeLearningDueAt(new Date(), result.dueInMinutes ?? 0)
      : null;

  // Campos FSRS: gravados apenas quando o deck usa o agendador FSRS.
  const fsrsData =
    scheduler === 'fsrs'
      ? {
          stability: result.card.stability ?? null,
          difficulty: result.card.difficulty ?? null,
          lastReviewAt: new Date(),
        }
      : {};

  await prisma.$transaction([
    prisma.card.update({
      where: { id: card.id },
      data: {
        state: result.card.state,
        interval: result.card.interval,
        ease: result.card.ease,
        reps: result.card.reps,
        lapses: result.card.lapses,
        learningStep: result.card.learningStep,
        dueDate,
        learningDueAt,
        ...fsrsData,
      },
    }),
    prisma.reviewLog.create({
      data: {
        cardId: card.id,
        userId,
        day,
        rating: parsed.data.rating,
        prevState: srsCard.state,
        nextState: result.card.state,
        prevInterval: srsCard.interval,
        nextInterval: result.card.interval,
        ease: result.card.ease,
        // Dados de otimização FSRS (null em decks SM-2).
        elapsedDays: scheduler === 'fsrs' ? elapsedDays : null,
        scheduledDays: scheduler === 'fsrs' ? result.dueInDays : null,
      },
    }),
  ]);

  revalidatePath('/study');
  return {
    ok: true,
    nextDue: toDayKey(dueDate),
    state: result.card.state,
    ...(learningDueAt ? { nextLearningAt: learningDueAt.toISOString() } : {}),
  };
}

/**
 * Desfaz a última avaliação de um cartão no dia (como Ctrl+Z do Anki).
 *
 * Reverte o cartão para os valores do último `ReviewLog` do próprio card no
 * dia do usuário (`prevState`/`prevInterval`/`ease`), recalcula o vencimento a
 * partir do estado anterior e apaga esse log — tudo numa transação. Escopado
 * por ownership (deck.userId). Falha com `{ ok:false }` se não houver log do
 * cartão no dia.
 */
export async function undoLastReview(input: unknown): Promise<UndoReviewResult> {
  const parsed = reviewUndoSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: 'Dados inválidos' };
  }

  const userId = await getCurrentUserId();
  const day = fromDayKey(todayKey());

  const card = await prisma.card.findFirst({
    where: { id: parsed.data.cardId, deck: { userId } },
    select: {
      id: true,
      front: true,
      back: true,
      reps: true,
      lapses: true,
      deck: { select: { id: true, name: true, color: true } },
    },
  });
  if (!card) {
    return { ok: false, error: 'Cartão não encontrado' };
  }

  // Último log do cartão **no dia** — só ele é reversível.
  const log = await prisma.reviewLog.findFirst({
    where: { cardId: card.id, userId, day },
    orderBy: { createdAt: 'desc' },
  });
  if (!log) {
    return { ok: false, error: 'Nada para desfazer' };
  }

  const prevState = log.prevState as CardState;
  // Reconstrói o estado anterior: learning volta ao passo 0; review recupera o
  // intervalo anterior; new zera o que a avaliação havia inicializado.
  const interval = prevState === 'review' ? log.prevInterval : 0;
  const learningStep = 0;
  const dueDate = computeDueDate(todayKey(), 0);
  const learningDueAt = prevState === 'learning' ? new Date() : null;
  // Cada estado anterior tem um número esperado de reps/lapses; não dá para
  // reconstruir com exatidão (o log não os guarda), então recuamos 1 rep e
  // 1 lapse quando a avaliação desfeita os incrementou.
  const reps = Math.max(0, card.reps - (prevState === 'learning' ? 0 : 1));
  const lapses = Math.max(0, card.lapses - (log.rating === 'again' && prevState === 'review' ? 1 : 0));

  await prisma.$transaction([
    prisma.card.update({
      where: { id: card.id },
      data: {
        state: prevState,
        interval,
        ease: log.ease,
        reps,
        lapses,
        learningStep,
        dueDate,
        learningDueAt,
      },
    }),
    prisma.reviewLog.delete({ where: { id: log.id } }),
  ]);

  revalidatePath('/study');
  return {
    ok: true,
    state: prevState,
    nextDue: toDayKey(dueDate),
    deckId: card.deck.id,
    deckName: card.deck.name,
    deckColor: card.deck.color,
    front: card.front,
    back: card.back,
    ...(learningDueAt ? { nextLearningAt: learningDueAt.toISOString() } : {}),
  };
}
