import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { todayKey, toDayKey } from '@/lib/dates';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// `redirect` lança internamente no Next; nos testes apenas o tornamos observável.
const redirectMock = vi.fn();
vi.mock('next/navigation', () => ({
  redirect: (url: string) => {
    redirectMock(url);
    // Encerra a execução da action como o Next faz, sem explodir o teste.
    throw new Error(`REDIRECT:${url}`);
  },
}));

vi.mock('@/lib/auth', () => ({
  getCurrentUserId: async () => {
    const user = await prisma.user.findFirstOrThrow();
    return user.id;
  },
}));

const { createDeck, updateDeck, setDeckArchived, deleteDeck } = await import(
  '@/app/(app)/study/decks/actions'
);
const { createCard, updateCard, deleteCard, createNote, updateNote, deleteNote } = await import(
  '@/app/(app)/study/cards/actions'
);

const hasDatabase =
  !!process.env.DATABASE_URL && /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL);

function form(entries: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

/** Executa uma action que faz redirect e captura o destino lançado. */
async function runWithRedirect<T>(fn: () => Promise<T>): Promise<string> {
  try {
    await fn();
    throw new Error('esperava redirect');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.startsWith('REDIRECT:')) throw err;
    return msg.slice('REDIRECT:'.length);
  }
}

let userId: string;
const createdDeckIds: string[] = [];

/** Cria uma Note 'basic' e o Card correspondente (noteId obrigatório). */
async function makeCard(
  deckId: string,
  data: { front?: string; back?: string } & Record<string, unknown> = {},
) {
  const front = data.front ?? 'f';
  const back = data.back ?? 'b';
  const { front: _f, back: _b, ...rest } = data;
  const note = await prisma.note.create({
    data: { deckId, type: 'basic', fields: { front, back } },
  });
  return prisma.card.create({ data: { deckId, noteId: note.id, front, back, ...rest } });
}

describe.skipIf(!hasDatabase)('study actions (integração)', () => {
  beforeAll(async () => {
    userId = (await prisma.user.findFirstOrThrow()).id;
  });

  afterAll(async () => {
    if (createdDeckIds.length) {
      await prisma.deck.deleteMany({ where: { id: { in: createdDeckIds } } }).catch(() => {});
    }
    await prisma.$disconnect();
  });

  describe('decks', () => {
    it('createDeck cria e redireciona para /study', async () => {
      const dest = await runWithRedirect(() =>
        createDeck({ ok: false }, form({ name: 'Deck Teste', color: '#1c7ed6' })),
      );
      expect(dest).toBe('/study');

      const deck = await prisma.deck.findFirstOrThrow({
        where: { userId, name: 'Deck Teste' },
      });
      createdDeckIds.push(deck.id);
      expect(deck.description).toBeNull();
      // Defaults aplicados quando os limites não vêm no form.
      expect(deck.newPerDay).toBe(20);
      expect(deck.reviewsPerDay).toBe(200);
    });

    it('createDeck persiste limites newPerDay/reviewsPerDay', async () => {
      const dest = await runWithRedirect(() =>
        createDeck(
          { ok: false },
          form({ name: 'Deck Limites', color: '#1c7ed6', newPerDay: '5', reviewsPerDay: '50' }),
        ),
      );
      expect(dest).toBe('/study');

      const deck = await prisma.deck.findFirstOrThrow({
        where: { userId, name: 'Deck Limites' },
      });
      createdDeckIds.push(deck.id);
      expect(deck.newPerDay).toBe(5);
      expect(deck.reviewsPerDay).toBe(50);
    });

    it('createDeck persiste leechThreshold', async () => {
      await runWithRedirect(() =>
        createDeck({ ok: false }, form({ name: 'Deck Leech', color: '#1c7ed6', leechThreshold: '4' })),
      );
      const deck = await prisma.deck.findFirstOrThrow({ where: { userId, name: 'Deck Leech' } });
      createdDeckIds.push(deck.id);
      expect(deck.leechThreshold).toBe(4);
    });

    it('createDeck aceita 0 (ilimitado)', async () => {      await runWithRedirect(() =>
        createDeck(
          { ok: false },
          form({ name: 'Deck Zero', color: '#1c7ed6', newPerDay: '0', reviewsPerDay: '0' }),
        ),
      );
      const deck = await prisma.deck.findFirstOrThrow({ where: { userId, name: 'Deck Zero' } });
      createdDeckIds.push(deck.id);
      expect(deck.newPerDay).toBe(0);
      expect(deck.reviewsPerDay).toBe(0);
    });

    it('createDeck rejeita nome vazio', async () => {
      const res = await createDeck({ ok: false }, form({ name: '   ' }));
      expect(res.ok).toBe(false);
      expect(res.fieldErrors?.name).toBeTruthy();
    });

    it('updateDeck altera campos e redireciona para o detalhe', async () => {
      const deck = await prisma.deck.create({
        data: { userId, name: 'Antes', color: '#239a3b' },
      });
      createdDeckIds.push(deck.id);

      const dest = await runWithRedirect(() =>
        updateDeck(
          deck.id,
          { ok: false },
          form({ name: 'Depois', color: '#e03131', newPerDay: '7', reviewsPerDay: '70' }),
        ),
      );
      expect(dest).toBe(`/study/decks/${deck.id}`);

      const updated = await prisma.deck.findUniqueOrThrow({ where: { id: deck.id } });
      expect(updated.name).toBe('Depois');
      expect(updated.color).toBe('#e03131');
      expect(updated.newPerDay).toBe(7);
      expect(updated.reviewsPerDay).toBe(70);
    });

    it('updateDeck falha para deck inexistente', async () => {
      const res = await updateDeck('nao-existe', { ok: false }, form({ name: 'X' }));
      expect(res.ok).toBe(false);
    });

    it('setDeckArchived alterna archivedAt', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'Arquivar' } });
      createdDeckIds.push(deck.id);

      await setDeckArchived(deck.id, true);
      let d = await prisma.deck.findUniqueOrThrow({ where: { id: deck.id } });
      expect(d.archivedAt).not.toBeNull();

      await setDeckArchived(deck.id, false);
      d = await prisma.deck.findUniqueOrThrow({ where: { id: deck.id } });
      expect(d.archivedAt).toBeNull();
    });

    it('deleteDeck remove o deck e seus cartões (cascade)', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'Excluir' } });
      await makeCard(deck.id, { front: 'f', back: 'b' });

      await deleteDeck(deck.id);

      expect(await prisma.deck.findUnique({ where: { id: deck.id } })).toBeNull();
      expect(await prisma.card.count({ where: { deckId: deck.id } })).toBe(0);
    });
  });

  describe('cards', () => {
    it('createCard cria cartão new vencendo hoje e redireciona', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'Cards' } });
      createdDeckIds.push(deck.id);

      const dest = await runWithRedirect(() =>
        createCard({ ok: false }, form({ deckId: deck.id, front: 'Q', back: 'A' })),
      );
      expect(dest).toBe(`/study/decks/${deck.id}`);

      const card = await prisma.card.findFirstOrThrow({ where: { deckId: deck.id } });
      expect(card.front).toBe('Q');
      expect(card.state).toBe('new');
      expect(toDayKey(card.dueDate)).toBe(todayKey());
    });

    it('createCard recusa deck de outro usuário (ownership)', async () => {
      const other = await prisma.user.create({
        data: { email: `cards-other-${Date.now()}@test.dev` },
      });
      const otherDeck = await prisma.deck.create({
        data: { userId: other.id, name: 'Outro' },
      });
      try {
        const res = await createCard(
          { ok: false },
          form({ deckId: otherDeck.id, front: 'x', back: 'y' }),
        );
        expect(res.ok).toBe(false);
      } finally {
        await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('createCard rejeita frente/verso vazios', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'Invalid' } });
      createdDeckIds.push(deck.id);

      const res = await createCard({ ok: false }, form({ deckId: deck.id, front: '', back: 'A' }));
      expect(res.ok).toBe(false);
      expect(res.fieldErrors?.front).toBeTruthy();
    });

    it('updateCard altera frente/verso e redireciona', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'EditCard' } });
      createdDeckIds.push(deck.id);
      const card = await makeCard(deck.id, { front: 'old', back: 'old' });

      const dest = await runWithRedirect(() =>
        updateCard(card.id, { ok: false }, form({ front: 'new', back: 'novo' })),
      );
      expect(dest).toBe(`/study/decks/${deck.id}`);

      const updated = await prisma.card.findUniqueOrThrow({ where: { id: card.id } });
      expect(updated.front).toBe('new');
      expect(updated.back).toBe('novo');
    });

    it('updateCard recusa cartão de outro usuário', async () => {
      const other = await prisma.user.create({
        data: { email: `uc-other-${Date.now()}@test.dev` },
      });
      const otherDeck = await prisma.deck.create({ data: { userId: other.id, name: 'OC' } });
      const otherCard = await makeCard(otherDeck.id, { front: 'x', back: 'y' });
      try {
        const res = await updateCard(otherCard.id, { ok: false }, form({ front: 'z' }));
        expect(res.ok).toBe(false);
        const after = await prisma.card.findUniqueOrThrow({ where: { id: otherCard.id } });
        expect(after.front).toBe('x');
      } finally {
        await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
      }
    });

    it('deleteCard remove o cartão', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'DelCard' } });
      createdDeckIds.push(deck.id);
      const card = await makeCard(deck.id, { front: 'f', back: 'b' });

      await deleteCard(card.id);
      expect(await prisma.card.findUnique({ where: { id: card.id } })).toBeNull();
    });

    it('deleteCard ignora cartão de outro usuário', async () => {
      const other = await prisma.user.create({
        data: { email: `dc-other-${Date.now()}@test.dev` },
      });
      const otherDeck = await prisma.deck.create({ data: { userId: other.id, name: 'DC' } });
      const otherCard = await makeCard(otherDeck.id, { front: 'f', back: 'b' });
      try {
        await deleteCard(otherCard.id);
        expect(await prisma.card.findUnique({ where: { id: otherCard.id } })).not.toBeNull();
      } finally {
        await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
      }
    });
  });

  describe('notes', () => {
    it('createNote basic cria 1 card', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteBasic' } });
      createdDeckIds.push(deck.id);

      const dest = await runWithRedirect(() =>
        createNote({ ok: false }, form({ deckId: deck.id, type: 'basic', front: 'Q', back: 'A' })),
      );
      expect(dest).toBe(`/study/decks/${deck.id}`);

      const note = await prisma.note.findFirstOrThrow({
        where: { deckId: deck.id },
        include: { cards: true },
      });
      expect(note.type).toBe('basic');
      expect(note.cards).toHaveLength(1);
      expect(note.cards[0]!.front).toBe('Q');
      expect(note.cards[0]!.ordinal).toBe(0);
    });

    it('createNote basic_reversed cria 2 cards', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteRev' } });
      createdDeckIds.push(deck.id);

      await runWithRedirect(() =>
        createNote(
          { ok: false },
          form({ deckId: deck.id, type: 'basic_reversed', front: 'Q', back: 'A' }),
        ),
      );

      const note = await prisma.note.findFirstOrThrow({
        where: { deckId: deck.id },
        include: { cards: { orderBy: { ordinal: 'asc' } } },
      });
      expect(note.cards).toHaveLength(2);
      expect(note.cards[1]!.front).toBe('A');
      expect(note.cards[1]!.back).toBe('Q');
    });

    it('createNote cloze cria 1 card por grupo', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteCloze' } });
      createdDeckIds.push(deck.id);

      await runWithRedirect(() =>
        createNote(
          { ok: false },
          form({ deckId: deck.id, type: 'cloze', text: 'A {{c1::mito}} dá {{c2::ATP}}.' }),
        ),
      );

      const note = await prisma.note.findFirstOrThrow({
        where: { deckId: deck.id },
        include: { cards: true },
      });
      expect(note.cards).toHaveLength(2);
    });

    it('createNote cloze rejeita texto sem marcação', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteClozeBad' } });
      createdDeckIds.push(deck.id);

      const res = await createNote(
        { ok: false },
        form({ deckId: deck.id, type: 'cloze', text: 'sem cloze' }),
      );
      expect(res.ok).toBe(false);
      expect(res.fieldErrors?.text).toBeTruthy();
    });

    it('updateNote preserva o estado SRS dos cards mantidos e regenera', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteUpdate' } });
      createdDeckIds.push(deck.id);

      const note = await prisma.note.create({
        data: {
          deckId: deck.id,
          type: 'basic_reversed',
          fields: { front: 'Q', back: 'A' },
        },
      });
      const c0 = await prisma.card.create({
        data: { deckId: deck.id, noteId: note.id, ordinal: 0, front: 'Q', back: 'A', state: 'review', interval: 7, reps: 3 },
      });
      const c1 = await prisma.card.create({
        data: { deckId: deck.id, noteId: note.id, ordinal: 1, front: 'A', back: 'Q', state: 'new' },
      });

      // Muda para basic: o ordinal 1 deixa de existir (removido); o 0 é mantido.
      await runWithRedirect(() =>
        updateNote(note.id, { ok: false }, form({ type: 'basic', front: 'Q2', back: 'A2' })),
      );

      const kept = await prisma.card.findUnique({ where: { id: c0.id } });
      expect(kept).not.toBeNull();
      expect(kept!.state).toBe('review');
      expect(kept!.interval).toBe(7);
      expect(kept!.reps).toBe(3);
      expect(kept!.front).toBe('Q2');
      expect(kept!.back).toBe('A2');

      expect(await prisma.card.findUnique({ where: { id: c1.id } })).toBeNull();
    });

    it('deleteNote remove a nota e seus cards (cascade)', async () => {
      const deck = await prisma.deck.create({ data: { userId, name: 'NoteDel' } });
      createdDeckIds.push(deck.id);
      const note = await prisma.note.create({
        data: { deckId: deck.id, type: 'basic', fields: { front: 'f', back: 'b' } },
      });
      const card = await prisma.card.create({
        data: { deckId: deck.id, noteId: note.id, ordinal: 0, front: 'f', back: 'b' },
      });

      await deleteNote(note.id);

      expect(await prisma.note.findUnique({ where: { id: note.id } })).toBeNull();
      expect(await prisma.card.findUnique({ where: { id: card.id } })).toBeNull();
    });

    it('createNote recusa deck de outro usuário (ownership)', async () => {
      const other = await prisma.user.create({
        data: { email: `note-other-${Date.now()}@test.dev` },
      });
      const otherDeck = await prisma.deck.create({ data: { userId: other.id, name: 'ON' } });
      try {
        const res = await createNote(
          { ok: false },
          form({ deckId: otherDeck.id, type: 'basic', front: 'x', back: 'y' }),
        );
        expect(res.ok).toBe(false);
      } finally {
        await prisma.user.delete({ where: { id: other.id } }).catch(() => {});
      }
    });
  });
});
