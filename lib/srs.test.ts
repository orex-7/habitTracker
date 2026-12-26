import { describe, it, expect } from 'vitest';
import {
  applyRating,
  computeDueDate,
  computeLearningDueAt,
  applyFuzz,
  hashSeed,
  isLeech,
  DEFAULT_LEECH_THRESHOLD,
  FUZZ_RATIO,
  EASY_INTERVAL,
  GRADUATING_INTERVAL,
  INITIAL_EASE,
  LEARNING_STEPS_MIN,
  MIN_EASE,
  type SrsCard,
} from '@/lib/srs';
import { toDayKey, addUtcDays, fromDayKey } from '@/lib/dates';

function baseCard(overrides: Partial<SrsCard> = {}): SrsCard {
  return {
    state: 'new',
    interval: 0,
    ease: INITIAL_EASE,
    reps: 0,
    lapses: 0,
    learningStep: 0,
    ...overrides,
  };
}

describe('applyRating — cartão new', () => {
  it('again → learning step 0, mesmo dia', () => {
    const res = applyRating(baseCard(), 'again');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(0);
    expect(res.isLearningSameDay).toBe(true);
    expect(res.dueInDays).toBe(0);
  });

  it('hard → learning step 0, mesmo dia', () => {
    const res = applyRating(baseCard(), 'hard');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(0);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('good → learning step 1, mesmo dia', () => {
    const res = applyRating(baseCard(), 'good');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(1);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('easy → review com EASY_INTERVAL e ease inalterado', () => {
    const res = applyRating(baseCard(), 'easy');
    expect(res.card.state).toBe('review');
    expect(res.card.interval).toBe(EASY_INTERVAL);
    expect(res.card.ease).toBe(INITIAL_EASE);
    expect(res.card.reps).toBe(1);
    expect(res.isLearningSameDay).toBe(false);
    expect(res.dueInDays).toBe(EASY_INTERVAL);
  });
});

describe('applyRating — cartão learning', () => {
  it('good avança passo (não gradua no primeiro)', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 0 }), 'good');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(1);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('good no último passo gradua para review', () => {
    // LEARNING_STEPS_MIN = [1, 10] → último índice = 1.
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'good');
    expect(res.card.state).toBe('review');
    expect(res.card.interval).toBe(GRADUATING_INTERVAL);
    expect(res.card.reps).toBe(1);
    expect(res.isLearningSameDay).toBe(false);
  });

  it('again volta ao step 0', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'again');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(0);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('hard permanece no passo atual', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'hard');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(1);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('easy gradua imediatamente para review', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 0 }), 'easy');
    expect(res.card.state).toBe('review');
    expect(res.card.interval).toBe(EASY_INTERVAL);
    expect(res.isLearningSameDay).toBe(false);
  });
});

describe('applyRating — cartão review', () => {
  const review = (overrides: Partial<SrsCard> = {}) =>
    baseCard({ state: 'review', interval: 10, ease: 2.5, reps: 5, ...overrides });

  it('good multiplica pelo ease', () => {
    const res = applyRating(review(), 'good');
    expect(res.card.interval).toBe(Math.ceil(10 * 2.5));
    expect(res.card.reps).toBe(6);
    expect(res.isLearningSameDay).toBe(false);
  });

  it('hard aplica fator 1.2 e reduz ease em 0.15', () => {
    const res = applyRating(review(), 'hard');
    expect(res.card.interval).toBe(Math.ceil(10 * 1.2));
    expect(res.card.ease).toBeCloseTo(2.35, 5);
    expect(res.card.reps).toBe(6);
  });

  it('easy aplica ease*1.3 e aumenta ease em 0.15', () => {
    const res = applyRating(review(), 'easy');
    expect(res.card.interval).toBe(Math.ceil(10 * 2.5 * 1.3));
    expect(res.card.ease).toBeCloseTo(2.65, 5);
  });

  it('again gera lapse, volta para learning e reduz ease', () => {
    const res = applyRating(review({ lapses: 2 }), 'again');
    expect(res.card.state).toBe('learning');
    expect(res.card.learningStep).toBe(0);
    expect(res.card.lapses).toBe(3);
    expect(res.card.ease).toBeCloseTo(2.3, 5);
    expect(res.isLearningSameDay).toBe(true);
  });

  it('ease nunca fica abaixo de MIN_EASE', () => {
    const res = applyRating(review({ ease: 1.3 }), 'again');
    expect(res.card.ease).toBe(MIN_EASE);
  });

  it('intervalo mínimo de 1 dia ao sair do review', () => {
    const res = applyRating(review({ interval: 1, ease: 1.3 }), 'good');
    expect(res.card.interval).toBeGreaterThanOrEqual(1);
  });
});

describe('applyRating — dueInMinutes (learning por minuto)', () => {
  it('new + again/hard → passo 0 (1 min)', () => {
    expect(applyRating(baseCard(), 'again').dueInMinutes).toBe(LEARNING_STEPS_MIN[0]);
    expect(applyRating(baseCard(), 'hard').dueInMinutes).toBe(LEARNING_STEPS_MIN[0]);
  });

  it('new + good → passo 1 (10 min)', () => {
    expect(applyRating(baseCard(), 'good').dueInMinutes).toBe(LEARNING_STEPS_MIN[1]);
  });

  it('learning + again volta ao passo 0 (1 min)', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'again');
    expect(res.dueInMinutes).toBe(LEARNING_STEPS_MIN[0]);
  });

  it('learning + hard repete o passo atual', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'hard');
    expect(res.dueInMinutes).toBe(LEARNING_STEPS_MIN[1]);
  });

  it('learning + good avança para o próximo passo (10 min)', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 0 }), 'good');
    expect(res.dueInMinutes).toBe(LEARNING_STEPS_MIN[1]);
  });

  it('graduar (good no último passo) limpa dueInMinutes', () => {
    const res = applyRating(baseCard({ state: 'learning', learningStep: 1 }), 'good');
    expect(res.card.state).toBe('review');
    expect(res.dueInMinutes).toBeUndefined();
  });

  it('easy (new e learning) gradua sem dueInMinutes', () => {
    expect(applyRating(baseCard(), 'easy').dueInMinutes).toBeUndefined();
    expect(
      applyRating(baseCard({ state: 'learning', learningStep: 0 }), 'easy').dueInMinutes,
    ).toBeUndefined();
  });
});

describe('computeLearningDueAt', () => {
  it('soma os minutos ao instante informado (timestamp absoluto)', () => {
    const now = new Date('2026-03-05T12:00:00Z');
    const due = computeLearningDueAt(now, 10);
    expect(due.getTime()).toBe(now.getTime() + 10 * 60_000);
    expect(due.toISOString()).toBe('2026-03-05T12:10:00.000Z');
  });

  it('não depende de meia-noite nem de fuso', () => {
    const now = new Date('2026-03-05T23:59:00Z');
    expect(computeLearningDueAt(now, 1).toISOString()).toBe('2026-03-06T00:00:00.000Z');
  });
});

describe('computeDueDate', () => {
  it('respeita a base UTC (meia-noite) e soma dias', () => {
    const day = '2026-03-05';
    const due = computeDueDate(day, 4);
    expect(toDayKey(due)).toBe('2026-03-09');
    expect(due.getUTCHours()).toBe(0);
    expect(due.getTime()).toBe(addUtcDays(fromDayKey(day), 4).getTime());
  });

  it('dueInDays 0 = hoje', () => {
    expect(toDayKey(computeDueDate('2026-03-05', 0))).toBe('2026-03-05');
  });

  it('aceita dias negativos (seed no passado)', () => {
    expect(toDayKey(computeDueDate('2026-03-05', -3))).toBe('2026-03-02');
  });
});

describe('applyFuzz', () => {
  it('fica dentro de ±5% do intervalo base', () => {
    for (let seed = 0; seed < 200; seed++) {
      const base = 30;
      const fuzzed = applyFuzz(base, seed);
      expect(fuzzed).toBeGreaterThanOrEqual(Math.floor(base * (1 - FUZZ_RATIO)));
      expect(fuzzed).toBeLessThanOrEqual(Math.ceil(base * (1 + FUZZ_RATIO)));
    }
  });

  it('é determinístico para o mesmo seed', () => {
    expect(applyFuzz(50, 12345)).toBe(applyFuzz(50, 12345));
  });

  it('nunca desce abaixo de 1 dia', () => {
    for (let seed = 0; seed < 100; seed++) {
      expect(applyFuzz(1, seed)).toBe(1);
    }
    expect(applyFuzz(0, 7)).toBe(1);
  });

  it('hashSeed é estável e não-negativo', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'));
    expect(hashSeed('abc')).toBeGreaterThanOrEqual(0);
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'));
  });

  it('não aplica fuzz em learning/graduação (sem id)', () => {
    const noId = applyRating(baseCard(), 'good');
    expect(noId.card.state).toBe('learning');
  });

  it('aplica fuzz no review apenas quando o card tem id', () => {
    const base: SrsCard = {
      state: 'review',
      interval: 10,
      ease: 2.5,
      reps: 5,
      lapses: 0,
      learningStep: 0,
    };
    const plain = applyRating(base, 'good');
    expect(plain.card.interval).toBe(Math.ceil(10 * 2.5));

    const seeded = applyRating({ ...base, id: 'card-1' }, 'good');
    const expected = applyFuzz(Math.ceil(10 * 2.5), hashSeed('card-1'));
    expect(seeded.card.interval).toBe(expected);
  });
});

describe('isLeech', () => {
  it('é verdadeiro a partir do threshold', () => {
    expect(isLeech(7, 8)).toBe(false);
    expect(isLeech(8, 8)).toBe(true);
    expect(isLeech(9, 8)).toBe(true);
  });

  it('respeita thresholds por deck', () => {
    expect(isLeech(5, 5)).toBe(true);
    expect(isLeech(5, 10)).toBe(false);
  });

  it('usa o default 8', () => {
    expect(isLeech(DEFAULT_LEECH_THRESHOLD, DEFAULT_LEECH_THRESHOLD)).toBe(true);
    expect(isLeech(DEFAULT_LEECH_THRESHOLD - 1, DEFAULT_LEECH_THRESHOLD)).toBe(false);
  });
});
