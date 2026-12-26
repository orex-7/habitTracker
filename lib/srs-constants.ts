/** Notas dos 4 botões de avaliação. */
export type Rating = 'again' | 'hard' | 'good' | 'easy';
/** Estados possíveis de um cartão. */
export type CardState = 'new' | 'learning' | 'review';

/** Passos de aprendizado em minutos (1 min, 10 min). */
export const LEARNING_STEPS_MIN = [1, 10] as const;

/** Intervalo (dias) ao graduar para o estado review por "good" no último passo. */
export const GRADUATING_INTERVAL = 1;
/** Intervalo (dias) ao sair direto para review por "easy". */
export const EASY_INTERVAL = 4;

/** Ease factor mínimo (nunca abaixo disso). */
export const MIN_EASE = 1.3;
/** Ease factor inicial de um cartão. */
export const INITIAL_EASE = 2.5;

/** Amplitude do fuzz aplicado ao intervalo de review (±5%). */
export const FUZZ_RATIO = 0.05;
