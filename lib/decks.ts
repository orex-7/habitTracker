import { prisma } from '@/lib/db';
import { fromDayKey, addUtcDays, type DayKey } from '@/lib/dates';
import type { CardState } from '@/lib/srs';
import { isLeech } from '@/lib/srs';
import { buildForecast, computeRetention, type ForecastPoint, type Retention } from '@/lib/forecast';

/** Um item da fila de estudo (dados mínimos para render). */
export interface StudyQueueItem {
  id: string;
  front: string;
  back: string;
  state: CardState;
  deckId: string;
  deckName: string;
  deckColor: string;
  /** Lapses acumulados (para o selo de leech). */
  lapses: number;
  /** Limite de lapses do deck (threshold de leech). */
  leechThreshold: number;
  /** Derivado: lapses >= leechThreshold (sem suspensão automática). */
  isLeech: boolean;
}

/** Fila do dia + contadores de exibição dos limites restantes. */
export interface StudyQueueResult {
  items: StudyQueueItem[];
  /** Novos ainda disponíveis hoje (soma dos limites por deck; decks ilimitados não contam). */
  remainingNew: number;
  /** Revisões ainda disponíveis hoje (idem). */
  remainingReviews: number;
}

/** Ordem de prioridade dos estados na fila: learning antes de review antes de new. */
const STATE_ORDER: Record<CardState, number> = {
  learning: 0,
  review: 1,
  new: 2,
};

/** Contadores diários de um deck derivados do ReviewLog (decisão 3). */
export interface DailyCounters {
  deckId: string;
  /** Cards que saíram de `new` hoje (prevState='new'). */
  newIntroduced: number;
  /** Revisões reais feitas hoje (prevState='review'). */
  reviewsDone: number;
}

/**
 * Agrega o ReviewLog do dia por deck e por estado anterior.
 * Learning não conta para nenhum dos dois limites (decisão 3).
 */
export async function getDailyCounters(
  userId: string,
  dayKey: DayKey,
  deckId?: string,
): Promise<DailyCounters[]> {
  const day = fromDayKey(dayKey);

  const rows = await prisma.reviewLog.groupBy({
    by: ['prevState'],
    where: {
      userId,
      day,
      card: { deck: { userId, ...(deckId ? { id: deckId } : {}) } },
    },
    _count: { _all: true },
  });

  const counters: DailyCounters = { deckId: deckId ?? '', newIntroduced: 0, reviewsDone: 0 };
  for (const row of rows) {
    if (row.prevState === 'new') counters.newIntroduced = row._count._all;
    if (row.prevState === 'review') counters.reviewsDone = row._count._all;
  }
  return [counters];
}

/** Candidato interno da fila, com os dados do deck para aplicar limites. */
interface QueueCandidate extends StudyQueueItem {
  dueDate: Date;
  learningDueAt: Date | null;
  newPerDay: number;
  reviewsPerDay: number;
}


/**
 * Fila do dia para um usuário: cards vencidos (dueDate <= hoje), escopados por
 * ownership via join no deck (o Card não tem userId). Ordena learning/again
 * primeiro, depois review vencidos, depois new.
 *
 * Respeita os limites diários por deck (decisão 5): agrupa os candidatos por
 * deck e inclui no máx. `max(0, newPerDay - newIntroduced)` novos e
 * `max(0, reviewsPerDay - reviewsDone)` em review. Learning ignora limites.
 */
export async function getStudyQueue(
  userId: string,
  dayKey: DayKey,
  deckId?: string,
): Promise<StudyQueueResult> {
  const due = fromDayKey(dayKey);
  const now = new Date();

  const [cards, counters] = await Promise.all([
    prisma.card.findMany({
      where: {
        dueDate: { lte: due },
        deck: { userId, ...(deckId ? { id: deckId } : {}) },
      },
      select: {
        id: true,
        front: true,
        back: true,
        state: true,
        dueDate: true,
        learningDueAt: true,
        lapses: true,
        deck: {
          select: {
            id: true,
            name: true,
            color: true,
            newPerDay: true,
            reviewsPerDay: true,
            leechThreshold: true,
          },
        },
      },
    }),
    getDailyCounters(userId, dayKey, deckId),
  ]);

  const introducedByDeck = new Map<string, number>();
  const reviewsByDeck = new Map<string, number>();
  for (const c of counters) {
    introducedByDeck.set(c.deckId, c.newIntroduced);
    reviewsByDeck.set(c.deckId, c.reviewsDone);
  }

  const candidates: QueueCandidate[] = cards
    // Learning só entra quando o vencimento por minuto já passou (ou não existe).
    .filter((c) => c.state !== 'learning' || !c.learningDueAt || c.learningDueAt <= now)
    .map((c) => ({
      id: c.id,
      front: c.front,
      back: c.back,
      state: c.state as CardState,
      deckId: c.deck.id,
      deckName: c.deck.name,
      deckColor: c.deck.color,
      lapses: c.lapses,
      leechThreshold: c.deck.leechThreshold,
      isLeech: isLeech(c.lapses, c.deck.leechThreshold),
      dueDate: c.dueDate,
      learningDueAt: c.learningDueAt,
      newPerDay: c.deck.newPerDay,
      reviewsPerDay: c.deck.reviewsPerDay,
    }));

  // Agrupa por deck para aplicar os limites por deck (soma na fila mista).
  const byDeck = new Map<string, QueueCandidate[]>();
  for (const c of candidates) {
    const list = byDeck.get(c.deckId) ?? [];
    list.push(c);
    byDeck.set(c.deckId, list);
  }

  const allowed: QueueCandidate[] = [];
  let remainingNew = 0;
  let remainingReviews = 0;

  for (const [id, list] of byDeck) {
    const deck = list[0]!;
    const newIntroduced = introducedByDeck.get(id) ?? 0;
    const reviewsDone = reviewsByDeck.get(id) ?? 0;

    const newRemaining =
      deck.newPerDay === 0 ? Number.POSITIVE_INFINITY : Math.max(0, deck.newPerDay - newIntroduced);
    const reviewRemaining =
      deck.reviewsPerDay === 0
        ? Number.POSITIVE_INFINITY
        : Math.max(0, deck.reviewsPerDay - reviewsDone);

    remainingNew += newRemaining === Number.POSITIVE_INFINITY ? 0 : newRemaining;
    remainingReviews += reviewRemaining === Number.POSITIVE_INFINITY ? 0 : reviewRemaining;

    let newUsed = 0;
    let reviewUsed = 0;
    for (const c of list) {
      if (c.state === 'learning') {
        allowed.push(c);
      } else if (c.state === 'review') {
        if (reviewUsed < reviewRemaining) {
          allowed.push(c);
          reviewUsed += 1;
        }
      } else if (c.state === 'new') {
        if (newUsed < newRemaining) {
          allowed.push(c);
          newUsed += 1;
        }
      }
    }
  }

  // Ordem final: learning → review → new. Learning por learningDueAt (mais
  // vencido primeiro); os demais por dueDate.
  const queue = allowed
    .sort((a, b) => {
      const byState = STATE_ORDER[a.state] - STATE_ORDER[b.state];
      if (byState !== 0) return byState;
      if (a.state === 'learning') {
        const at = a.learningDueAt?.getTime() ?? 0;
        const bt = b.learningDueAt?.getTime() ?? 0;
        return at - bt;
      }
      return a.dueDate.getTime() - b.dueDate.getTime();
    })
    .map(({ dueDate: _dueDate, learningDueAt: _l, newPerDay: _n, reviewsPerDay: _r, ...item }) => item);

  return { items: queue, remainingNew, remainingReviews };
}

/** Contagem de cards por estado para os decks de um usuário. */
export interface StateCounts {
  new: number;
  learning: number;
  review: number;
}

/** KPI de um deck na listagem. */
export interface DeckSummary {
  id: string;
  name: string;
  description: string | null;
  color: string;
  archivedAt: Date | null;
  counts: StateCounts;
  dueToday: number;
  total: number;
}

function emptyCounts(): StateCounts {
  return { new: 0, learning: 0, review: 0 };
}

/** Lista os decks do usuário com contagens por estado e vencidos hoje. */
export async function getDeckSummaries(userId: string, dayKey: DayKey): Promise<DeckSummary[]> {
  const due = fromDayKey(dayKey);

  const decks = await prisma.deck.findMany({
    where: { userId },
    orderBy: [{ archivedAt: 'asc' }, { createdAt: 'asc' }],
  });

  if (decks.length === 0) return [];

  const grouped = await prisma.card.groupBy({
    by: ['deckId', 'state'],
    where: { deck: { userId } },
    _count: { _all: true },
  });

  const dueGrouped = await prisma.card.groupBy({
    by: ['deckId'],
    where: { deck: { userId }, dueDate: { lte: due } },
    _count: { _all: true },
  });

  const countsByDeck = new Map<string, StateCounts>();
  for (const row of grouped) {
    const counts = countsByDeck.get(row.deckId) ?? emptyCounts();
    if (row.state === 'new' || row.state === 'learning' || row.state === 'review') {
      counts[row.state] = row._count._all;
    }
    countsByDeck.set(row.deckId, counts);
  }

  const dueByDeck = new Map<string, number>();
  for (const row of dueGrouped) {
    dueByDeck.set(row.deckId, row._count._all);
  }

  return decks.map((deck) => {
    const counts = countsByDeck.get(deck.id) ?? emptyCounts();
    const total = counts.new + counts.learning + counts.review;
    return {
      id: deck.id,
      name: deck.name,
      description: deck.description,
      color: deck.color,
      archivedAt: deck.archivedAt,
      counts,
      dueToday: dueByDeck.get(deck.id) ?? 0,
      total,
    };
  });
}

/** KPIs gerais de estudo do usuário. */
export interface StudyOverview {
  totalCards: number;
  dueToday: number;
  counts: StateCounts;
  deckCount: number;
  /** Retenção real (revisões ativas), com total de amostras. */
  retention: Retention;
  /** Quantos cards vencem nos próximos 7 dias (inclusive hoje). */
  dueNext7Days: number;
}

export async function getStudyOverview(userId: string, dayKey: DayKey): Promise<StudyOverview> {
  const due = fromDayKey(dayKey);
  const in7 = addUtcDays(due, 7);

  const [totalCards, dueToday, grouped, deckCount, dueNext7Days, retention] = await Promise.all([
    prisma.card.count({ where: { deck: { userId } } }),
    prisma.card.count({ where: { deck: { userId }, dueDate: { lte: due } } }),
    prisma.card.groupBy({
      by: ['state'],
      where: { deck: { userId } },
      _count: { _all: true },
    }),
    prisma.deck.count({ where: { userId, archivedAt: null } }),
    prisma.card.count({ where: { deck: { userId }, dueDate: { lt: in7 } } }),
    getRetention(userId),
  ]);

  const counts = emptyCounts();
  for (const row of grouped) {
    if (row.state === 'new' || row.state === 'learning' || row.state === 'review') {
      counts[row.state] = row._count._all;
    }
  }

  return { totalCards, dueToday, counts, deckCount, retention, dueNext7Days };
}

/**
 * Previsão de vencimentos nos próximos `horizonDays` dias, escopada por
 * ownership (via join no deck). Opcionalmente restrita a um deck.
 */
export async function getForecast(
  userId: string,
  dayKey: DayKey,
  deckId?: string,
  horizonDays = 30,
): Promise<ForecastPoint[]> {
  const cards = await prisma.card.findMany({
    where: { deck: { userId, ...(deckId ? { id: deckId } : {}) } },
    select: { state: true, dueDate: true },
  });
  return buildForecast(cards, dayKey, horizonDays);
}

/**
 * Retenção real do usuário (só revisões com prevState='review'). `sinceKey`
 * limita ao período a partir do dia informado (inclusive). Opcional por deck.
 */
export async function getRetention(
  userId: string,
  sinceKey?: DayKey,
  deckId?: string,
): Promise<Retention> {
  const logs = await prisma.reviewLog.findMany({
    where: {
      userId,
      ...(sinceKey ? { day: { gte: fromDayKey(sinceKey) } } : {}),
      ...(deckId ? { card: { deck: { id: deckId, userId } } } : {}),
    },
    select: { rating: true, prevState: true },
  });
  return computeRetention(logs);
}
