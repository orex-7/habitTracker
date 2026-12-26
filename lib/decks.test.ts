import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '@/lib/db';
import { todayKey, fromDayKey } from '@/lib/dates';
import { getStudyQueue, getDailyCounters } from '@/lib/decks';

const hasDatabase =
  !!process.env.DATABASE_URL && /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL);

let userId: string;
const createdDeckIds: string[] = [];

async function makeDeck(
  name: string,
  opts: { newPerDay?: number; reviewsPerDay?: number; leechThreshold?: number } = {},
): Promise<string> {
  const deck = await prisma.deck.create({
    data: {
      userId,
      name,
      newPerDay: opts.newPerDay ?? 20,
      reviewsPerDay: opts.reviewsPerDay ?? 200,
      leechThreshold: opts.leechThreshold ?? 8,
    },
  });
  createdDeckIds.push(deck.id);
  return deck.id;
}

async function makeNote(deckId: string, front: string, back = 'b'): Promise<string> {
  const note = await prisma.note.create({
    data: { deckId, type: 'basic', fields: { front, back } },
  });
  return note.id;
}

async function makeCard(deckId: string, state: string): Promise<string> {
  const noteId = await makeNote(deckId, `f-${state}-${Math.random()}`);
  const card = await prisma.card.create({
    data: { deckId, noteId, front: `f-${state}-${Math.random()}`, back: 'b', state, dueDate: fromDayKey(todayKey()) },
  });
  return card.id;
}

async function logFor(cardId: string, prevState: string): Promise<void> {
  await prisma.reviewLog.create({
    data: {
      cardId,
      userId,
      day: fromDayKey(todayKey()),
      rating: 'good',
      prevState,
      nextState: prevState === 'new' ? 'learning' : 'review',
      prevInterval: 0,
      nextInterval: 0,
      ease: 2.5,
    },
  });
}

describe.skipIf(!hasDatabase)('getStudyQueue (limites diários)', () => {
  beforeAll(async () => {
    userId = (await prisma.user.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    if (createdDeckIds.length) {
      await prisma.deck.deleteMany({ where: { id: { in: createdDeckIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  });

  it('corta novos no limite newPerDay', async () => {
    const deckId = await makeDeck('limite-novos', { newPerDay: 2, reviewsPerDay: 0 });
    for (let i = 0; i < 5; i++) await makeCard(deckId, 'new');

    const { items, remainingNew } = await getStudyQueue(userId, todayKey(), deckId);
    const news = items.filter((i) => i.state === 'new');
    expect(news.length).toBe(2);
    expect(remainingNew).toBe(2);
  });

  it('desconta novos já introduzidos hoje (prevState=new)', async () => {
    const deckId = await makeDeck('limite-novos-log', { newPerDay: 3, reviewsPerDay: 0 });
    const cards = [];
    for (let i = 0; i < 5; i++) cards.push(await makeCard(deckId, 'new'));
    await logFor(cards[0]!, 'new');

    const { items, remainingNew } = await getStudyQueue(userId, todayKey(), deckId);
    expect(items.filter((i) => i.state === 'new').length).toBe(2);
    expect(remainingNew).toBe(2);

    const counters = await getDailyCounters(userId, todayKey(), deckId);
    expect(counters[0]!.newIntroduced).toBe(1);
    expect(counters[0]!.reviewsDone).toBe(0);
  });

  it('corta revisões no limite reviewsPerDay', async () => {
    const deckId = await makeDeck('limite-rev', { newPerDay: 0, reviewsPerDay: 1 });
    for (let i = 0; i < 4; i++) await makeCard(deckId, 'review');

    const { items, remainingReviews } = await getStudyQueue(userId, todayKey(), deckId);
    expect(items.filter((i) => i.state === 'review').length).toBe(1);
    expect(remainingReviews).toBe(1);
  });

  it('newPerDay=0 e reviewsPerDay=0 significam ilimitado', async () => {
    const deckId = await makeDeck('ilimitado', { newPerDay: 0, reviewsPerDay: 0 });
    for (let i = 0; i < 4; i++) await makeCard(deckId, 'new');
    for (let i = 0; i < 3; i++) await makeCard(deckId, 'review');

    const { items } = await getStudyQueue(userId, todayKey(), deckId);
    expect(items.filter((i) => i.state === 'new').length).toBe(4);
    expect(items.filter((i) => i.state === 'review').length).toBe(3);
  });

  it('learning ignora limites', async () => {
    const deckId = await makeDeck('learning-sem-limite', { newPerDay: 0, reviewsPerDay: 0 });
    for (let i = 0; i < 3; i++) await makeCard(deckId, 'learning');

    const { items } = await getStudyQueue(userId, todayKey(), deckId);
    expect(items.filter((i) => i.state === 'learning').length).toBe(3);
  });

  it('learning com learningDueAt futuro sai da fila; vencido aparece primeiro', async () => {
    const deckId = await makeDeck('learning-minutos', { newPerDay: 0, reviewsPerDay: 0 });
    const overdue = await prisma.card.create({
      data: {
        deckId,
        noteId: await makeNote(deckId, 'atrasado'),
        front: 'atrasado',
        back: 'b',
        state: 'learning',
        dueDate: fromDayKey(todayKey()),
        learningDueAt: new Date(Date.now() - 120_000),
      },
    });
    const future = await prisma.card.create({
      data: {
        deckId,
        noteId: await makeNote(deckId, 'futuro'),
        front: 'futuro',
        back: 'b',
        state: 'learning',
        dueDate: fromDayKey(todayKey()),
        learningDueAt: new Date(Date.now() + 10 * 60_000),
      },
    });

    const { items } = await getStudyQueue(userId, todayKey(), deckId);
    const ids = items.map((i) => i.id);
    expect(ids).toContain(overdue.id);
    expect(ids).not.toContain(future.id);
    // O learning vencido vem antes de qualquer outro estado presente.
    expect(items[0]!.id).toBe(overdue.id);
  });

  it('ordena learning → review → new e intercala limites na fila mista', async () => {
    const deckA = await makeDeck('mista-a', { newPerDay: 1, reviewsPerDay: 0 });
    const deckB = await makeDeck('mista-b', { newPerDay: 1, reviewsPerDay: 0 });
    await makeCard(deckA, 'new');
    await makeCard(deckA, 'new');
    await makeCard(deckB, 'new');
    await makeCard(deckB, 'learning');

    const { items } = await getStudyQueue(userId, todayKey());
    const mine = items.filter((i) => i.deckId === deckA || i.deckId === deckB);
    // 1 learning (deckB) + 1 new por deck (limite) = 3.
    expect(mine.filter((i) => i.state === 'learning').length).toBe(1);
    expect(mine.filter((i) => i.state === 'new').length).toBe(2);
    // learning precede new.
    const firstNew = mine.findIndex((i) => i.state === 'new');
    const lastLearning = mine.map((i) => i.state).lastIndexOf('learning');
    expect(lastLearning).toBeLessThan(firstNew);
  });

  it('expoe isLeech conforme o threshold do deck', async () => {
    const deckId = await makeDeck('leech-deck', { newPerDay: 0, reviewsPerDay: 0, leechThreshold: 3 });
    const leechCard = await makeCard(deckId, 'review');
    await prisma.card.update({ where: { id: leechCard }, data: { lapses: 3 } });
    const okCard = await makeCard(deckId, 'review');
    await prisma.card.update({ where: { id: okCard }, data: { lapses: 2 } });

    const { items } = await getStudyQueue(userId, todayKey(), deckId);
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.get(leechCard)!.isLeech).toBe(true);
    expect(byId.get(leechCard)!.leechThreshold).toBe(3);
    expect(byId.get(okCard)!.isLeech).toBe(false);
  });
});
