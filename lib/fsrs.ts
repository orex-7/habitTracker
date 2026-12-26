import {
  EASY_INTERVAL,
  GRADUATING_INTERVAL,
  LEARNING_STEPS_MIN,
  type CardState,
  type Rating,
} from '@/lib/srs-constants';
import type { SrsResult } from '@/lib/srs';

/**
 * Implementação FSRS-4.5 (pesos default), exposta com a mesma interface de
 * `applyRating` do SM-2 (`SrsResult`), para o despachante de `lib/srs.ts`.
 *
 * Referência: especificação pública do FSRS-4.5. Os 17 pesos são os default.
 */

/** Pesos default do FSRS-4.5. */
export const FSRS_DEFAULT_W = [
  0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367, 1.0461,
  2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755,
] as const;

export type FsrsWeights = readonly number[];

/** Decaimento e fator da curva de esquecimento (FSRS-4.5). */
const DECAY = -0.5;
const FACTOR = 19 / 81;

/** Grade FSRS (1..4) a partir da nossa nota. */
export function gradeOf(rating: Rating): 1 | 2 | 3 | 4 {
  switch (rating) {
    case 'again':
      return 1;
    case 'hard':
      return 2;
    case 'good':
      return 3;
    case 'easy':
      return 4;
  }
}

/** Limita um valor ao intervalo [min, max]. */
function clamp(x: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, x));
}

/** Estabilidade inicial S0(G). */
export function initialStability(grade: number, w: FsrsWeights = FSRS_DEFAULT_W): number {
  return Math.max(0.1, w[grade - 1] ?? 1);
}

/** Dificuldade inicial D0(G), limitada a [1, 10]. */
export function initialDifficulty(grade: number, w: FsrsWeights = FSRS_DEFAULT_W): number {
  const d = (w[4] ?? 5) - (grade - 3) * (w[5] ?? 1);
  return clamp(d, 1, 10);
}

/** Retrievability após `elapsedDays` com estabilidade `stability`. */
export function retrievability(elapsedDays: number, stability: number): number {
  if (stability <= 0) return 0;
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

/** Intervalo (dias) para uma retenção-alvo `requestRetention` e estabilidade `s`. */
export function intervalForStability(
  stability: number,
  requestRetention = 0.9,
): number {
  const raw = (stability / FACTOR) * (Math.pow(requestRetention, 1 / DECAY) - 1);
  return Math.max(1, Math.round(raw));
}

/** Próxima dificuldade após revisar com `grade`. */
export function nextDifficulty(
  difficulty: number,
  grade: number,
  w: FsrsWeights = FSRS_DEFAULT_W,
): number {
  const deltaD = -(w[6] ?? 1) * (grade - 3);
  const dPrime = difficulty + deltaD;
  const d0Easy = initialDifficulty(4, w);
  const meanReversion = (w[7] ?? 0.1) * d0Easy + (1 - (w[7] ?? 0.1)) * dPrime;
  return clamp(meanReversion, 1, 10);
}

/** Estabilidade após acerto (grade >= 2). */
export function stabilityAfterRecall(
  difficulty: number,
  stability: number,
  r: number,
  grade: number,
  w: FsrsWeights = FSRS_DEFAULT_W,
): number {
  const hardPenalty = grade === 2 ? (w[15] ?? 1) : 1;
  const easyBonus = grade === 4 ? (w[16] ?? 1) : 1;
  const inc =
    Math.exp(w[8] ?? 1) *
    (11 - difficulty) *
    Math.pow(stability, -(w[9] ?? 0)) *
    (Math.exp((w[10] ?? 0) * (1 - r)) - 1) *
    hardPenalty *
    easyBonus;
  return stability * (1 + inc);
}

/** Estabilidade após esquecimento (grade == 1). */
export function stabilityAfterForget(
  difficulty: number,
  stability: number,
  r: number,
  w: FsrsWeights = FSRS_DEFAULT_W,
): number {
  const sMin =
    (w[11] ?? 1) *
    Math.pow(difficulty, -(w[12] ?? 0)) *
    (Math.pow(stability + 1, w[13] ?? 0) - 1) *
    Math.exp((w[14] ?? 0) * (1 - r));
  return Math.min(sMin, stability);
}

/** Parâmetros FSRS de um cartão (persistidos no `Card`). */
export interface FsrsCard {
  state: CardState;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  learningStep: number;
  /** Estabilidade (null = ainda não inicializada). */
  stability: number | null;
  /** Dificuldade (null = ainda não inicializada). */
  difficulty: number | null;
}

export interface FsrsResult extends SrsResult {
  stability: number;
  difficulty: number;
}

/** Minutos do passo de aprendizado (mesma tabela do SM-2). */
function stepMinutes(step: number): number {
  const idx = Math.max(0, Math.min(step, LEARNING_STEPS_MIN.length - 1));
  return LEARNING_STEPS_MIN[idx]!;
}

const lastStep = LEARNING_STEPS_MIN.length - 1;

/**
 * Aplica uma nota segundo o FSRS-4.5. New/learning seguem os passos de
 * aprendizado (como o SM-2, e como o próprio Anki), mas a estabilidade e a
 * dificuldade são inicializadas/atualizadas a cada revisão; a saída para review
 * usa o intervalo derivado da estabilidade.
 *
 * `elapsedDays` = dias desde a última revisão (usado para a retrievability);
 * para um card novo/ nunca revisado, é 0.
 */
export function applyRatingFSRS(
  card: FsrsCard,
  rating: Rating,
  elapsedDays = 0,
  requestRetention = 0.9,
  w: FsrsWeights = FSRS_DEFAULT_W,
): FsrsResult {
  const grade = gradeOf(rating);

  switch (card.state) {
    case 'new':
      return applyFsrsNew(card, grade, elapsedDays, requestRetention, w);
    case 'learning':
      return applyFsrsLearning(card, grade, elapsedDays, requestRetention, w);
    case 'review':
      return applyFsrsReview(card, grade, elapsedDays, requestRetention, w);
  }
}

function applyFsrsNew(
  card: FsrsCard,
  grade: number,
  elapsedDays: number,
  rr: number,
  w: FsrsWeights,
): FsrsResult {
  const stability = initialStability(grade, w);
  const difficulty = initialDifficulty(grade, w);
  const base: FsrsCard = { ...card, stability, difficulty };

  if (grade === 4 /* easy */) {
    const interval = Math.max(EASY_INTERVAL, intervalForStability(stability, rr));
    return {
      card: { ...base, state: 'review', interval, ease: card.ease, reps: card.reps + 1, learningStep: 0 },
      dueInDays: interval,
      isLearningSameDay: false,
      stability,
      difficulty,
    };
  }
  if (grade === 3 /* good */) {
    return {
      card: { ...base, state: 'learning', learningStep: 1 },
      dueInDays: 0,
      dueInMinutes: stepMinutes(1),
      isLearningSameDay: true,
      stability,
      difficulty,
    };
  }
  // again / hard → primeiro passo.
  void elapsedDays;
  return {
    card: { ...base, state: 'learning', learningStep: 0 },
    dueInDays: 0,
    dueInMinutes: stepMinutes(0),
    isLearningSameDay: true,
    stability,
    difficulty,
  };
}

function applyFsrsLearning(
  card: FsrsCard,
  grade: number,
  elapsedDays: number,
  rr: number,
  w: FsrsWeights,
): FsrsResult {
  const stability = card.stability ?? initialStability(3, w);
  const difficulty = card.difficulty ?? initialDifficulty(3, w);
  const r = retrievability(elapsedDays, stability);

  if (grade === 1 /* again */) {
    const s = stabilityAfterForget(difficulty, stability, r, w);
    return {
      card: { ...card, state: 'learning', learningStep: 0, stability: s, difficulty, lapses: card.lapses + 1 },
      dueInDays: 0,
      dueInMinutes: stepMinutes(0),
      isLearningSameDay: true,
      stability: s,
      difficulty,
    };
  }

  const s = stabilityAfterRecall(difficulty, stability, r, grade, w);
  const d = nextDifficulty(difficulty, grade, w);

  if (grade === 4 /* easy */) {
    const interval = Math.max(EASY_INTERVAL, intervalForStability(s, rr));
    return {
      card: { ...card, state: 'review', interval, stability: s, difficulty: d, reps: card.reps + 1, learningStep: 0 },
      dueInDays: interval,
      isLearningSameDay: false,
      stability: s,
      difficulty: d,
    };
  }

  const nextStep = grade === 2 /* hard */ ? card.learningStep : card.learningStep + 1;
  if (nextStep > lastStep) {
    // Gradua para review com intervalo derivado da estabilidade.
    const interval = Math.max(GRADUATING_INTERVAL, intervalForStability(s, rr));
    return {
      card: { ...card, state: 'review', interval, stability: s, difficulty: d, reps: card.reps + 1, learningStep: 0 },
      dueInDays: interval,
      isLearningSameDay: false,
      stability: s,
      difficulty: d,
    };
  }
  return {
    card: { ...card, state: 'learning', learningStep: nextStep, stability: s, difficulty: d },
    dueInDays: 0,
    dueInMinutes: stepMinutes(nextStep),
    isLearningSameDay: true,
    stability: s,
    difficulty: d,
  };
}

function applyFsrsReview(
  card: FsrsCard,
  grade: number,
  elapsedDays: number,
  rr: number,
  w: FsrsWeights,
): FsrsResult {
  const stability = card.stability ?? intervalForStability(card.interval, rr);
  const difficulty = card.difficulty ?? initialDifficulty(grade, w);
  const r = retrievability(elapsedDays, stability);

  if (grade === 1 /* again */) {
    const s = stabilityAfterForget(difficulty, stability, r, w);
    const d = nextDifficulty(difficulty, grade, w);
    return {
      card: {
        ...card,
        state: 'learning',
        learningStep: 0,
        stability: s,
        difficulty: d,
        lapses: card.lapses + 1,
      },
      dueInDays: 0,
      dueInMinutes: stepMinutes(0),
      isLearningSameDay: true,
      stability: s,
      difficulty: d,
    };
  }

  const s = stabilityAfterRecall(difficulty, stability, r, grade, w);
  const d = nextDifficulty(difficulty, grade, w);
  const interval = intervalForStability(s, rr);
  return {
    card: { ...card, state: 'review', interval, stability: s, difficulty: d, reps: card.reps + 1 },
    dueInDays: interval,
    isLearningSameDay: false,
    stability: s,
    difficulty: d,
  };
}
