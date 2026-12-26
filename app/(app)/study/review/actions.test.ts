import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { localDayKey, toDayKey, fromDayKey, todayKey } from '@/lib/dates';
import { applyFuzz, hashSeed } from '@/lib/srs';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

vi.mock('@/lib/auth', () => ({
  getCurrentUserId: async () => {
    const user = await prisma.user.findFirstOrThrow();
    return user.id;
  },
}));

const { submitReview, undoLastReview } = await import('@/app/(app)/study/review/actions');

/** Cria uma Note 'basic' e o Card correspondente (noteId obrigatório no schema). */
async function makeCard(
  deckId: string,
  data: {
    front?: string;
    back?: string;
    state?: string;
    dueDate?: Date;
  } & Record<string, unknown> = {},
) {
  const front = data.front ?? 'frente';
  const back = data.back ?? 'verso';
  const { front: _f, back: _b, ...rest } = data;
  const note = await prisma.note.create({
    data: { deckId, type: 'basic', fields: { front, back } },
  });
  return prisma.card.create({
    data: { deckId, noteId: note.id, front, back, ...rest },
  });
}

const hasDatabase =
  !!process.env.DATABASE_URL && /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL);

let userId: string;
let deckId: string;
let cardId: string;
let otherUserId: string;
let otherDeckId: string;
let otherCardId: string;

describe.skipIf(!hasDatabase)('submitReview (integração)', () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirstOrThrow();
    userId = user.id;

    const deck = await prisma.deck.create({
      data: { userId, name: 'Teste SRS', color: '#1c7ed6' },
    });
    deckId = deck.id;
    const card = await makeCard(deckId, {
      front: 'frente',
      back: 'verso',
      state: 'new',
      dueDate: fromDayKey(localDayKey()),
    });
    cardId = card.id;

    // Outro usuário, para validar ownership.
    const other = await prisma.user.create({
      data: { email: `srs-other-${Date.now()}@test.dev` },
    });
    otherUserId = other.id;
    const otherDeck = await prisma.deck.create({
      data: { userId: otherUserId, name: 'Outro', color: '#239a3b' },
    });
    otherDeckId = otherDeck.id;
    const otherCard = await makeCard(otherDeckId, { front: 'x', back: 'y' });
    otherCardId = otherCard.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: otherUserId } }).catch(() => {});
    await prisma.deck.delete({ where: { id: deckId } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('new + good transiciona para learning e cria ReviewLog', async () => {
    const before = await prisma.reviewLog.count({ where: { cardId } });
    const day = todayKey();
    const res = await submitReview({ cardId, rating: 'good' });

    expect(res.ok).toBe(true);
    expect(res.state).toBe('learning');
    expect(res.nextDue).toBe(day);
    // Learning: vem com o timestamp exato de retorno (~10 min à frente).
    expect(res.nextLearningAt).toBeTruthy();
    const minutes = (Date.parse(res.nextLearningAt!) - Date.now()) / 60_000;
    expect(minutes).toBeGreaterThan(9);
    expect(minutes).toBeLessThanOrEqual(10);

    const card = await prisma.card.findUniqueOrThrow({ where: { id: cardId } });
    expect(card.state).toBe('learning');
    expect(card.learningStep).toBe(1);
    expect(card.learningDueAt).not.toBeNull();
    expect(toDayKey(card.dueDate)).toBe(day);

    const logs = await prisma.reviewLog.findMany({ where: { cardId } });
    expect(logs.length).toBe(before + 1);
    const last = logs[logs.length - 1]!;
    expect(last.rating).toBe('good');
    expect(last.prevState).toBe('new');
    expect(last.nextState).toBe('learning');
    expect(last.userId).toBe(userId);
    expect(toDayKey(last.day)).toBe(day);
  });

  it('good no último passo gradua e limpa learningDueAt', async () => {
    // Card já no último passo de learning.
    await prisma.card.update({
      where: { id: cardId },
      data: { state: 'learning', learningStep: 1, learningDueAt: new Date(Date.now() - 60_000) },
    });

    const res = await submitReview({ cardId, rating: 'good' });
    expect(res.ok).toBe(true);
    expect(res.state).toBe('review');
    expect(res.nextLearningAt).toBeUndefined();

    const card = await prisma.card.findUniqueOrThrow({ where: { id: cardId } });
    expect(card.state).toBe('review');
    expect(card.learningDueAt).toBeNull();
  });

  it('falha para card de outro usuário (ownership)', async () => {
    const res = await submitReview({ cardId: otherCardId, rating: 'good' });
    expect(res.ok).toBe(false);

    const card = await prisma.card.findUniqueOrThrow({ where: { id: otherCardId } });
    expect(card.state).toBe('new'); // inalterado
    const logs = await prisma.reviewLog.count({ where: { cardId: otherCardId } });
    expect(logs).toBe(0);
  });

  it('rejeita rating inválido', async () => {
    const res = await submitReview({ cardId, rating: 'bogus' });
    expect(res.ok).toBe(false);
  });

  it('aplica fuzz determinístico no intervalo de review', async () => {
    const deck = await prisma.deck.create({ data: { userId, name: 'Fuzz' } });
    const c = await makeCard(deck.id, {
      front: 'fz',
      back: 'bz',
      state: 'review',
      interval: 10,
      ease: 2.5,
      reps: 5,
      dueDate: fromDayKey(todayKey()),
    });
    try {
      const res = await submitReview({ cardId: c.id, rating: 'good' });
      expect(res.ok).toBe(true);
      const base = Math.ceil(10 * 2.5); // 25
      const after = await prisma.card.findUniqueOrThrow({ where: { id: c.id } });
      const expected = applyFuzz(base, hashSeed(c.id));
      expect(after.interval).toBe(expected);
      expect(after.interval).toBeGreaterThanOrEqual(Math.floor(base * 0.95));
      expect(after.interval).toBeLessThanOrEqual(Math.ceil(base * 1.05));
    } finally {
      await prisma.deck.delete({ where: { id: deck.id } }).catch(() => {});
    }
  });

  it('deck FSRS grava stability/difficulty/lastReviewAt', async () => {
    const deck = await prisma.deck.create({
      data: { userId, name: 'FSRS', scheduler: 'fsrs' },
    });
    const c = await makeCard(deck.id, {
      front: 'fs',
      back: 'bs',
      state: 'review',
      interval: 10,
      ease: 2.5,
      reps: 5,
      dueDate: fromDayKey(todayKey()),
    });
    try {
      const res = await submitReview({ cardId: c.id, rating: 'good' });
      expect(res.ok).toBe(true);

      const after = await prisma.card.findUniqueOrThrow({ where: { id: c.id } });
      expect(after.stability).not.toBeNull();
      expect(after.difficulty).not.toBeNull();
      expect(after.lastReviewAt).not.toBeNull();

      const log = await prisma.reviewLog.findFirstOrThrow({
        where: { cardId: c.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(log.elapsedDays).not.toBeNull();
      expect(log.scheduledDays).not.toBeNull();
    } finally {
      await prisma.deck.delete({ where: { id: deck.id } }).catch(() => {});
    }
  });

  it('deck SM-2 não grava campos FSRS', async () => {
    const deck = await prisma.deck.create({ data: { userId, name: 'SM2only' } });
    const c = await makeCard(deck.id, {
      front: 'sm',
      back: 'bm',
      state: 'review',
      interval: 10,
      ease: 2.5,
      reps: 5,
      dueDate: fromDayKey(todayKey()),
    });
    try {
      const res = await submitReview({ cardId: c.id, rating: 'good' });
      expect(res.ok).toBe(true);

      const after = await prisma.card.findUniqueOrThrow({ where: { id: c.id } });
      expect(after.stability).toBeNull();
      expect(after.difficulty).toBeNull();
      expect(after.lastReviewAt).toBeNull();

      const log = await prisma.reviewLog.findFirstOrThrow({
        where: { cardId: c.id },
        orderBy: { createdAt: 'desc' },
      });
      expect(log.elapsedDays).toBeNull();
      expect(log.scheduledDays).toBeNull();
    } finally {
      await prisma.deck.delete({ where: { id: deck.id } }).catch(() => {});
    }
  });
});

describe.skipIf(!hasDatabase)('undoLastReview (integração)', () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirstOrThrow();
    userId = user.id;

    const deck = await prisma.deck.create({
      data: { userId, name: 'Teste Undo', color: '#1c7ed6' },
    });
    deckId = deck.id;

    const other = await prisma.user.create({
      data: { email: `undo-other-${Date.now()}@test.dev` },
    });
    otherUserId = other.id;
    const otherDeck = await prisma.deck.create({
      data: { userId: otherUserId, name: 'Outro', color: '#239a3b' },
    });
    otherDeckId = otherDeck.id;
    const otherCard = await makeCard(otherDeckId, { front: 'x', back: 'y' });
    otherCardId = otherCard.id;
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: otherUserId } }).catch(() => {});
    await prisma.deck.delete({ where: { id: deckId } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('reverte um review good restaurando estado/intervalo e apaga o log', async () => {
    const card = await makeCard(deckId, {
      front: 'f',
      back: 'b',
      state: 'review',
      interval: 10,
      ease: 2.5,
      reps: 5,
      dueDate: fromDayKey(todayKey()),
    });

    const res = await submitReview({ cardId: card.id, rating: 'good' });
    expect(res.ok).toBe(true);

    const after = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
    expect(after.interval).toBe(25); // ceil(10 * 2.5)
    expect(after.reps).toBe(6);

    const undo = await undoLastReview({ cardId: card.id });
    expect(undo.ok).toBe(true);
    expect(undo.state).toBe('review');

    const restored = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
    expect(restored.state).toBe('review');
    expect(restored.interval).toBe(10);
    expect(restored.reps).toBe(5);
    expect(toDayKey(restored.dueDate)).toBe(todayKey());
    expect(restored.learningDueAt).toBeNull();

    const logs = await prisma.reviewLog.count({ where: { cardId: card.id } });
    expect(logs).toBe(0);

    await prisma.card.delete({ where: { id: card.id } }).catch(() => {});
  });

  it('reverte para new quando a única avaliação partiu de new', async () => {
    const card = await makeCard(deckId, {
      front: 'f2',
      back: 'b2',
      state: 'new',
      dueDate: fromDayKey(todayKey()),
    });

    await submitReview({ cardId: card.id, rating: 'again' });
    const undo = await undoLastReview({ cardId: card.id });
    expect(undo.ok).toBe(true);
    expect(undo.state).toBe('new');

    const restored = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
    expect(restored.state).toBe('new');
    expect(restored.interval).toBe(0);
    expect(restored.learningDueAt).toBeNull();

    await prisma.card.delete({ where: { id: card.id } }).catch(() => {});
  });

  it('falha sem log do dia (nada para desfazer)', async () => {
    const card = await makeCard(deckId, { front: 'f3', back: 'b3', state: 'new' });
    const res = await undoLastReview({ cardId: card.id });
    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    await prisma.card.delete({ where: { id: card.id } }).catch(() => {});
  });

  it('respeita ownership: não desfaz card de outro usuário', async () => {
    const otherCardLog = await makeCard(otherDeckId, { front: 'z', back: 'w', state: 'new' });
    await prisma.reviewLog.create({
      data: {
        cardId: otherCardLog.id,
        userId: otherUserId,
        day: fromDayKey(todayKey()),
        rating: 'good',
        prevState: 'new',
        nextState: 'learning',
        prevInterval: 0,
        nextInterval: 0,
        ease: 2.5,
      },
    });

    const res = await undoLastReview({ cardId: otherCardLog.id });
    expect(res.ok).toBe(false);

    // Log preservado (nada revertido).
    const logs = await prisma.reviewLog.count({ where: { cardId: otherCardLog.id } });
    expect(logs).toBe(1);
    await prisma.card.delete({ where: { id: otherCardLog.id } }).catch(() => {});
  });

  it('rejeita cardId inválido', async () => {
    const res = await undoLastReview({ cardId: '' });
    expect(res.ok).toBe(false);
  });
});
