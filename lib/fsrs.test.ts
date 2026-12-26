import { describe, it, expect } from 'vitest';
import {
  applyRatingFSRS,
  gradeOf,
  initialStability,
  initialDifficulty,
  retrievability,
  intervalForStability,
  nextDifficulty,
  stabilityAfterRecall,
  stabilityAfterForget,
  FSRS_DEFAULT_W,
  type FsrsCard,
} from '@/lib/fsrs';

function baseFsrs(overrides: Partial<FsrsCard> = {}): FsrsCard {
  return {
    state: 'new',
    interval: 0,
    ease: 2.5,
    reps: 0,
    lapses: 0,
    learningStep: 0,
    stability: null,
    difficulty: null,
    ...overrides,
  };
}

describe('gradeOf', () => {
  it('mapeia as 4 notas para 1..4', () => {
    expect(gradeOf('again')).toBe(1);
    expect(gradeOf('hard')).toBe(2);
    expect(gradeOf('good')).toBe(3);
    expect(gradeOf('easy')).toBe(4);
  });
});

describe('helpers FSRS-4.5', () => {
  it('estabilidade inicial cresce com a nota', () => {
    expect(initialStability(1)).toBeLessThan(initialStability(2));
    expect(initialStability(2)).toBeLessThan(initialStability(3));
    expect(initialStability(3)).toBeLessThan(initialStability(4));
  });

  it('dificuldade inicial decresce com a nota e fica em [1,10]', () => {
    expect(initialDifficulty(1)).toBeGreaterThan(initialDifficulty(4));
    expect(initialDifficulty(1)).toBeLessThanOrEqual(10);
    expect(initialDifficulty(4)).toBeGreaterThanOrEqual(1);
  });

  it('retrievability cai com o tempo e vai de ~1 a ~0', () => {
    expect(retrievability(0, 10)).toBeCloseTo(1, 5);
    expect(retrievability(10, 10)).toBeGreaterThan(retrievability(50, 10));
    expect(retrievability(10, 10)).toBeCloseTo(0.9, 1); // S=10 → ~90% em 10 dias
  });

  it('intervalForStability é monotônico e ≥ 1 dia', () => {
    expect(intervalForStability(1)).toBeGreaterThanOrEqual(1);
    expect(intervalForStability(50)).toBeGreaterThan(intervalForStability(10));
  });

  it('nextDifficulty sobe ao errar e cai ao acertar fácil', () => {
    const d = 5;
    expect(nextDifficulty(d, 1)).toBeGreaterThan(d);
    expect(nextDifficulty(d, 4)).toBeLessThan(d);
  });

  it('stabilityAfterRecall aumenta a estabilidade', () => {
    const s = 10;
    const d = 5;
    expect(stabilityAfterRecall(d, s, 0.9, 3)).toBeGreaterThan(s);
  });

  it('stabilityAfterForget nunca excede a estabilidade anterior', () => {
    const s = 10;
    const d = 5;
    const sf = stabilityAfterForget(d, s, 0.9);
    expect(sf).toBeLessThanOrEqual(s);
    expect(sf).toBeGreaterThan(0);
  });
});

describe('applyRatingFSRS — transições', () => {
  it('new + good → learning step 1 (mesmo dia)', () => {
    const res = applyRatingFSRS(baseFsrs(), 'good');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(1);
    expect(res.isLearningSameDay).toBe(true);
    expect(res.stability).toBeGreaterThan(0);
    expect(res.difficulty).toBeGreaterThanOrEqual(1);
  });

  it('new + easy → review com estabilidade inicial', () => {
    const res = applyRatingFSRS(baseFsrs(), 'easy');
    expect(res.card.state).toBe('review');
    expect(res.card.interval).toBeGreaterThanOrEqual(1);
    expect(res.stability).toBeGreaterThan(0);
  });

  it('new + again → learning step 0', () => {
    const res = applyRatingFSRS(baseFsrs(), 'again');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(0);
  });

  it('learning + good no último passo gradua para review', () => {
    const res = applyRatingFSRS(
      baseFsrs({ state: 'learning', learningStep: 1, stability: 5, difficulty: 5 }),
      'good',
      1,
    );
    expect(res.card.state).toBe('review');
    expect(res.card.interval).toBeGreaterThanOrEqual(1);
  });

  it('review + again → learning (lapse) e cai a estabilidade', () => {
    const res = applyRatingFSRS(
      baseFsrs({ state: 'review', interval: 30, stability: 40, difficulty: 5, reps: 5 }),
      'again',
      30,
    );
    expect(res.card.state).toBe('learning');
    expect(res.card.lapses).toBe(1);
    expect(res.stability).toBeLessThan(40);
  });
});

describe('applyRatingFSRS — monotonicidade no review', () => {
  const card = baseFsrs({
    state: 'review',
    interval: 10,
    stability: 20,
    difficulty: 5,
    reps: 3,
  });

  it('intervalo: easy > good > hard', () => {
    const easy = applyRatingFSRS(card, 'easy', 10).card.interval;
    const good = applyRatingFSRS(card, 'good', 10).card.interval;
    const hard = applyRatingFSRS(card, 'hard', 10).card.interval;
    expect(easy).toBeGreaterThan(good);
    expect(good).toBeGreaterThan(hard);
    expect(hard).toBeGreaterThanOrEqual(1);
  });

  it('estabilidade cresce com acertos e cai no lapse', () => {
    const s0 = 20;
    const good = applyRatingFSRS(card, 'good', 10);
    expect(good.stability).toBeGreaterThan(s0);

    const again = applyRatingFSRS(card, 'again', 10);
    expect(again.stability).toBeLessThan(s0);
  });

  it('usar os pesos default não altera a assinatura', () => {
    const res = applyRatingFSRS(card, 'good', 10, 0.9, FSRS_DEFAULT_W);
    expect(res.card.interval).toBeGreaterThanOrEqual(1);
  });
});
