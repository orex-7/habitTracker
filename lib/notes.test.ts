import { describe, it, expect } from 'vitest';
import { generateCards, renderCloze, clozeNumbers } from '@/lib/notes';

describe('generateCards — basic', () => {
  it('gera 1 cartão (front → back)', () => {
    const cards = generateCards({ type: 'basic', fields: { front: 'Q', back: 'A' } });
    expect(cards).toHaveLength(1);
    expect(cards[0]).toEqual({ front: 'Q', back: 'A', ordinal: 0 });
  });

  it('tolera type desconhecido como basic', () => {
    const cards = generateCards({ type: 'weird', fields: { front: 'Q', back: 'A' } });
    expect(cards).toHaveLength(1);
  });

  it('lida com fields malformados (strings vazias)', () => {
    const cards = generateCards({ type: 'basic', fields: null });
    expect(cards[0]).toEqual({ front: '', back: '', ordinal: 0 });
  });
});

describe('generateCards — basic_reversed', () => {
  it('gera 2 cartões (frente/verso e verso/frente)', () => {
    const cards = generateCards({ type: 'basic_reversed', fields: { front: 'Q', back: 'A' } });
    expect(cards).toHaveLength(2);
    expect(cards[0]).toEqual({ front: 'Q', back: 'A', ordinal: 0 });
    expect(cards[1]).toEqual({ front: 'A', back: 'Q', ordinal: 1 });
  });
});

describe('clozeNumbers', () => {
  it('extrai índices distintos ordenados', () => {
    expect(clozeNumbers('{{c2::b}} e {{c1::a}} e {{c2::c}}')).toEqual([1, 2]);
  });

  it('ignora texto sem marcações', () => {
    expect(clozeNumbers('sem cloze')).toEqual([]);
  });
});

describe('renderCloze', () => {
  const text = 'A {{c1::mitocôndria}} produz {{c2::ATP}}.';

  it('na frente, oculta apenas o grupo alvo', () => {
    expect(renderCloze(text, 1, false)).toBe('A [...] produz ATP.');
    expect(renderCloze(text, 2, false)).toBe('A mitocôndria produz [...].');
  });

  it('no verso, revela todos os grupos', () => {
    expect(renderCloze(text, 1, true)).toBe('A mitocôndria produz ATP.');
  });
});

describe('generateCards — cloze', () => {
  it('gera 1 cartão por grupo distinto', () => {
    const cards = generateCards({
      type: 'cloze',
      fields: { text: 'A {{c1::mitocôndria}} produz {{c2::ATP}}.' },
    });
    expect(cards).toHaveLength(2);
    expect(cards[0]!.ordinal).toBe(0);
    expect(cards[0]!.front).toBe('A [...] produz ATP.');
    expect(cards[0]!.back).toBe('A mitocôndria produz ATP.');
    expect(cards[1]!.ordinal).toBe(1);
    expect(cards[1]!.front).toBe('A mitocôndria produz [...].');
    expect(cards[1]!.back).toBe('A mitocôndria produz ATP.');
  });

  it('gera 0 cartões sem marcações', () => {
    const cards = generateCards({ type: 'cloze', fields: { text: 'texto puro' } });
    expect(cards).toHaveLength(0);
  });

  it('ordena os grupos por índice (c1 antes de c2)', () => {
    const cards = generateCards({
      type: 'cloze',
      fields: { text: '{{c3::x}} {{c1::y}} {{c2::z}}' },
    });
    expect(cards.map((c) => c.ordinal)).toEqual([0, 1, 2]);
    // ordinal 0 corresponde ao grupo c1 (y oculto).
    expect(cards[0]!.front).toBe('x [...] z');
  });
});
