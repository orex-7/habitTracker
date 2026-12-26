import { addUtcDays, fromDayKey, type DayKey } from '@/lib/dates';
import { applyRatingFSRS } from '@/lib/fsrs';

export {
  EASY_INTERVAL,
  FUZZ_RATIO,
  GRADUATING_INTERVAL,
  INITIAL_EASE,
  LEARNING_STEPS_MIN,
  MIN_EASE,
  type CardState,
  type Rating,
} from '@/lib/srs-constants';

import {
  EASY_INTERVAL,
  FUZZ_RATIO,
  GRADUATING_INTERVAL,
  LEARNING_STEPS_MIN,
  MIN_EASE,
  type CardState,
  type Rating,
} from '@/lib/srs-constants';

/**
 * Hash estável (FNV-1a 32 bits) de uma string, para semear o fuzz de forma
 * determinística por `card.id` (reprodutível entre execuções/testes).
 */
export function hashSeed(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Aplica fuzz de ±5% a um intervalo de review (em dias), arredondando para
 * cima e nunca abaixo de 1 dia. Determinístico para o mesmo `seed`.
 *
 * `seed` é um inteiro (use `hashSeed(id)`). Função pura.
 */
export function applyFuzz(interval: number, seed: number): number {
  if (interval <= 1) return 1;
  // Fração pseudoaleatória em [0,1) a partir do seed.
  const rand = ((seed % 10000) + 10000) % 10000 / 10000;
  const factor = 1 + (rand * 2 - 1) * FUZZ_RATIO; // 0.95 .. 1.05
  const fuzzed = Math.round(interval * factor);
  return Math.max(1, fuzzed);
}

/** Estado SRS de um cartão (parte relevante para o cálculo). */
export interface SrsCard {
  state: CardState;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  learningStep: number;
  /**
   * Identificador do cartão, usado apenas para o fuzz determinístico dos
   * intervalos de review (Fase 6). Ausente = sem fuzz (mantém o cálculo puro).
   */
  id?: string;
  /** Estabilidade FSRS (só usado com scheduler='fsrs'). */
  stability?: number | null;
  /** Dificuldade FSRS (só usado com scheduler='fsrs'). */
  difficulty?: number | null;
}

/** Resultado da aplicação de uma nota. */
export interface SrsResult {
  card: SrsCard;
  /** Vencimento em dias a partir de hoje (0 = mesmo dia). */
  dueInDays: number;
  /**
   * Intervalo preciso em minutos quando o cartão permanece em learning
   * (`state='learning'`). Ausente ao graduar para review.
   */
  dueInMinutes?: number;
  /** true = o cartão deve voltar à fila no mesmo dia. */
  isLearningSameDay: boolean;
}

/** Minutos do passo de aprendizado informado (clampado ao range válido). */
function stepMinutes(step: number): number {
  const idx = Math.max(0, Math.min(step, LEARNING_STEPS_MIN.length - 1));
  return LEARNING_STEPS_MIN[idx]!;
}

/** Limita o ease ao mínimo permitido. */
function clampEase(ease: number): number {
  return Math.max(MIN_EASE, ease);
}

/**
 * Aplica uma nota a um cartão segundo o SM-2 simplificado e retorna o novo
 * estado. Função pura (sem framework/banco), totalmente testável.
 */
export function applyRatingSM2(card: SrsCard, rating: Rating): SrsResult {
  switch (card.state) {
    case 'new':
      return applyNew(card, rating);
    case 'learning':
      return applyLearning(card, rating);
    case 'review':
      return applyReview(card, rating);
  }
}

function applyNew(card: SrsCard, rating: Rating): SrsResult {
  switch (rating) {
    case 'again':
    case 'hard':
      // Repete o primeiro passo no mesmo dia.
      return {
        card: { ...card, state: 'learning', learningStep: 0 },
        dueInDays: 0,
        dueInMinutes: stepMinutes(0),
        isLearningSameDay: true,
      };
    case 'good':
      return {
        card: { ...card, state: 'learning', learningStep: 1 },
        dueInDays: 0,
        dueInMinutes: stepMinutes(1),
        isLearningSameDay: true,
      };
    case 'easy':
      return {
        card: {
          ...card,
          state: 'review',
          interval: EASY_INTERVAL,
          ease: card.ease,
          reps: card.reps + 1,
          learningStep: 0,
        },
        dueInDays: EASY_INTERVAL,
        isLearningSameDay: false,
      };
  }
}

function applyLearning(card: SrsCard, rating: Rating): SrsResult {
  const lastStep = LEARNING_STEPS_MIN.length - 1;

  switch (rating) {
    case 'again':
      return {
        card: { ...card, state: 'learning', learningStep: 0 },
        dueInDays: 0,
        dueInMinutes: stepMinutes(0),
        isLearningSameDay: true,
      };
    case 'hard':
      // Permanece no passo atual (repete o intervalo do passo atual).
      return {
        card: { ...card, state: 'learning' },
        dueInDays: 0,
        dueInMinutes: stepMinutes(card.learningStep),
        isLearningSameDay: true,
      };
    case 'good': {
      const nextStep = card.learningStep + 1;
      if (nextStep > lastStep) {
        // Gradua para review.
        return {
          card: {
            ...card,
            state: 'review',
            interval: GRADUATING_INTERVAL,
            reps: card.reps + 1,
            learningStep: 0,
          },
          dueInDays: GRADUATING_INTERVAL,
          isLearningSameDay: false,
        };
      }
      return {
        card: { ...card, state: 'learning', learningStep: nextStep },
        dueInDays: 0,
        dueInMinutes: stepMinutes(nextStep),
        isLearningSameDay: true,
      };
    }
    case 'easy':
      // Graduação imediata.
      return {
        card: {
          ...card,
          state: 'review',
          interval: EASY_INTERVAL,
          reps: card.reps + 1,
          learningStep: 0,
        },
        dueInDays: EASY_INTERVAL,
        isLearningSameDay: false,
      };
  }
}

/** Aplica o fuzz determinístico por `card.id` (só quando há id). */
function maybeFuzz(interval: number, card: SrsCard): number {
  return card.id ? applyFuzz(interval, hashSeed(card.id)) : interval;
}

function applyReview(card: SrsCard, rating: Rating): SrsResult {
  switch (rating) {
    case 'again': {
      // Lapse: volta para learning step 0, ease penalizado.
      const ease = clampEase(card.ease - 0.2);
      return {
        card: {
          ...card,
          state: 'learning',
          learningStep: 0,
          ease,
          lapses: card.lapses + 1,
        },
        dueInDays: 0,
        isLearningSameDay: true,
      };
    }
    case 'hard': {
      const ease = clampEase(card.ease - 0.15);
      const interval = maybeFuzz(Math.max(1, Math.ceil(card.interval * 1.2)), card);
      return {
        card: { ...card, interval, ease, reps: card.reps + 1 },
        dueInDays: interval,
        isLearningSameDay: false,
      };
    }
    case 'good': {
      const interval = maybeFuzz(Math.max(1, Math.ceil(card.interval * card.ease)), card);
      return {
        card: { ...card, interval, reps: card.reps + 1 },
        dueInDays: interval,
        isLearningSameDay: false,
      };
    }
    case 'easy': {
      const ease = clampEase(card.ease + 0.15);
      const interval = maybeFuzz(Math.max(1, Math.ceil(card.interval * card.ease * 1.3)), card);
      return {
        card: { ...card, interval, ease, reps: card.reps + 1 },
        dueInDays: interval,
        isLearningSameDay: false,
      };
    }
  }
}

/**
 * Data de vencimento (meia-noite UTC) a partir de hoje + N dias.
 * Dias negativos são permitidos para seeds (vencimento no passado).
 */
export function computeDueDate(todayKey: DayKey, dueInDays: number): Date {
  return addUtcDays(fromDayKey(todayKey), dueInDays);
}

/**
 * Timestamp absoluto (UTC) de vencimento de um cartão em learning, somando os
 * minutos do passo a `now`. Comparado sempre com o `now()` real (imune a fuso).
 */
export function computeLearningDueAt(now: Date, dueInMinutes: number): Date {
  return new Date(now.getTime() + dueInMinutes * 60_000);
}

/** Limite padrão de lapses para marcar um card como "leech". */
export const DEFAULT_LEECH_THRESHOLD = 8;

/**
 * Um card é "leech" quando acumulou lapses >= threshold do deck. Não há
 * suspensão automática (decisão 7): é apenas um sinal derivado na leitura.
 */
export function isLeech(lapses: number, leechThreshold: number): boolean {
  return lapses >= leechThreshold;
}

/** Agendador de um deck (validado via Zod). */
export type Scheduler = 'sm2' | 'fsrs';

/** Opções do despachante `applyRating`. */
export interface ApplyRatingOptions {
  /** Agendador: 'sm2' (padrão) ou 'fsrs'. */
  scheduler?: Scheduler;
  /** Dias desde a última revisão (usado pelo FSRS para a retrievability). */
  elapsedDays?: number;
  /** Retenção-alvo do FSRS (padrão 0.9). */
  requestRetention?: number;
}

/**
 * Fachada que despacha para o SM-2 (padrão) ou o FSRS conforme o deck,
 * mantendo a mesma assinatura de retorno (`SrsResult`).
 */
export function applyRating(
  card: SrsCard,
  rating: Rating,
  options: ApplyRatingOptions = {},
): SrsResult {
  if (options.scheduler === 'fsrs') {
    return applyRatingFSRS(
      {
        state: card.state,
        interval: card.interval,
        ease: card.ease,
        reps: card.reps,
        lapses: card.lapses,
        learningStep: card.learningStep,
        stability: card.stability ?? null,
        difficulty: card.difficulty ?? null,
      },
      rating,
      options.elapsedDays ?? 0,
      options.requestRetention ?? 0.9,
    );
  }
  return applyRatingSM2(card, rating);
}
