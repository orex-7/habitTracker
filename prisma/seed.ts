import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/** Gera uma data à meia-noite local para um offset de dias atrás. */
function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

/** Converte uma DayKey (yyyy-MM-dd) para meia-noite UTC (base de ScheduledEvent). */
function dayKeyToUtc(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

/** DayKey (yyyy-MM-dd) de hoje em base UTC. */
function todayUtcKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`;
}

/** Soma dias a uma DayKey, em base UTC. */
function addDaysToKey(key: string, days: number): string {
  const d = dayKeyToUtc(key);
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(
    d.getUTCDate(),
  ).padStart(2, '0')}`;
}

/** PRNG determinístico para o seed ser reprodutível. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface HabitSeed {
  name: string;
  color: string;
  icon: string;
  targetFrequency: 'daily' | 'weekly3' | 'weekly';
  dailyTarget: number;
  /** Probabilidade base de registrar o hábito em um dia. */
  adherence: number;
  /** Valor máximo gerado em dias registrados. */
  maxValue: number;
}

const HABITS: HabitSeed[] = [
  {
    name: 'Ler',
    color: '#239a3b',
    icon: '📚',
    targetFrequency: 'daily',
    dailyTarget: 30, // 30 minutos
    adherence: 0.72,
    maxValue: 60,
  },
  {
    name: 'Beber água',
    color: '#1c7ed6',
    icon: '💧',
    targetFrequency: 'daily',
    dailyTarget: 8, // 8 copos
    adherence: 0.9,
    maxValue: 10,
  },
  {
    name: 'Meditar',
    color: '#9c36b5',
    icon: '🧘',
    targetFrequency: 'weekly3',
    dailyTarget: 1,
    adherence: 0.45,
    maxValue: 1,
  },
];

const HISTORY_DAYS = 400;

interface CardSeed {
  front: string;
  back: string;
}

interface DeckSeed {
  name: string;
  description: string;
  color: string;
  cards: CardSeed[];
}

const DECKS: DeckSeed[] = [
  {
    name: 'Inglês — Vocabulário',
    description: 'Palavras e expressões em inglês.',
    color: '#1c7ed6',
    cards: [
      { front: 'to grow', back: 'crescer, aumentar' },
      { front: 'however', back: 'no entanto, contudo' },
      { front: 'to afford', back: 'poder pagar / ter recursos para' },
      { front: 'a though', back: 'um pensamento' },
      { front: 'reluctant', back: 'relutante, hesitante' },
      { front: 'to gather', back: 'reunir, juntar' },
      { front: 'nearby', back: 'nas proximidades' },
      { front: 'to notice', back: 'notar, perceber' },
      { front: 'a journey', back: 'uma viagem, jornada' },
      { front: 'brave', back: 'corajoso, valente' },
      { front: 'to hire', back: 'contratar' },
      { front: 'spoiled', back: 'mimado / estragado' },
    ],
  },
  {
    name: 'Biologia',
    description: 'Conceitos básicos de biologia celular.',
    color: '#239a3b',
    cards: [
      { front: 'O que é mitocôndria?', back: 'Organela responsável pela respiração celular e produção de ATP.' },
      { front: 'O que é ribossomo?', back: 'Estrutura que realiza a síntese de proteínas.' },
      { front: 'Função do núcleo celular', back: 'Armazenar o material genético (DNA) e coordenar a célula.' },
      { front: 'O que é membrana plasmática?', back: 'Barreira seletiva que controla a entrada e saída de substâncias.' },
      { front: 'O que é fotossíntese?', back: 'Processo em que plantas convertem luz, água e CO2 em glicose e O2.' },
      { front: 'O que é mitose?', back: 'Divisão celular que gera duas células geneticamente idênticas.' },
      { front: 'O que é meiose?', back: 'Divisão celular que gera gametas com metade dos cromossomos.' },
      { front: 'O que é DNA?', back: 'Ácido desoxirribonucleico; carrega a informação genética.' },
      { front: 'O que é citoplasma?', back: 'Material entre o núcleo e a membrana, onde ocorrem reações.' },
      { front: 'O que são enzimas?', back: 'Proteínas que aceleram reações químicas (catalisadores).' },
    ],
  },
];

async function main(): Promise<void> {
  const email = 'demo@habitos.dev';
  const password = 'demo12345';

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.upsert({
    where: { email },
    update: { name: 'Usuário Demo', passwordHash },
    create: { email, name: 'Usuário Demo', passwordHash },
  });

  // Limpa hábitos anteriores do usuário demo (cascade nos logs).
  await prisma.habit.deleteMany({ where: { userId: user.id } });

  const rand = mulberry32(42);
  let totalLogs = 0;

  for (const seed of HABITS) {
    const habit = await prisma.habit.create({
      data: {
        userId: user.id,
        name: seed.name,
        color: seed.color,
        icon: seed.icon,
        targetFrequency: seed.targetFrequency,
        dailyTarget: seed.dailyTarget,
      },
    });

    const logs: { habitId: string; date: Date; value: number }[] = [];

    for (let offset = HISTORY_DAYS; offset >= 0; offset--) {
      const roll = rand();
      if (roll > seed.adherence) continue; // dia não registrado

      const value =
        seed.targetFrequency === 'daily' && seed.maxValue > 1
          ? Math.max(1, Math.round(rand() * seed.maxValue))
          : 1;

      logs.push({ habitId: habit.id, date: daysAgo(offset), value });
    }

    await prisma.habitLog.createMany({ data: logs });
    totalLogs += logs.length;
  }

  // Eventos de exemplo (independentes dos hábitos).
  await prisma.scheduledEvent.deleteMany({ where: { userId: user.id } });

  const todayKey = todayUtcKey();
  await prisma.scheduledEvent.createMany({
    data: [
      {
        userId: user.id,
        title: 'Consulta médica',
        description: 'Check-up anual',
        color: '#e03131',
        startDate: dayKeyToUtc(addDaysToKey(todayKey, 3)),
        startMinutes: 9 * 60,
        endMinutes: 10 * 60,
        frequency: 'none',
        repeatUntil: null,
      },
      {
        userId: user.id,
        title: 'Reunião de equipe',
        description: null,
        color: '#1c7ed6',
        startDate: dayKeyToUtc(todayKey),
        startMinutes: 14 * 60,
        endMinutes: 15 * 60,
        frequency: 'weekly',
        repeatUntil: null,
      },
      {
        userId: user.id,
        title: 'Pagar aluguel',
        description: 'Vence todo mês',
        color: '#e8590c',
        startDate: dayKeyToUtc(addDaysToKey(todayKey, 5)),
        startMinutes: null,
        endMinutes: null,
        frequency: 'monthly',
        repeatUntil: null,
      },
    ],
  });

  // Decks e cartões de exemplo (repetição espaçada).
  await prisma.deck.deleteMany({ where: { userId: user.id } });

  let totalCards = 0;
  const deckIds: string[] = [];
  for (const deckSeed of DECKS) {
    const deck = await prisma.deck.create({
      data: {
        userId: user.id,
        name: deckSeed.name,
        description: deckSeed.description,
        color: deckSeed.color,
      },
    });
    deckIds.push(deck.id);

    const cards = deckSeed.cards.map((card, i) => {
      // Distribui estados/vencimentos para a fila do dia ter conteúdo imediato.
      const mod = i % 5;
      if (mod === 0) {
        // Novo (vencimento hoje).
        return {
          deckId: deck.id,
          front: card.front,
          back: card.back,
          state: 'new',
          dueDate: dayKeyToUtc(todayKey),
          interval: 0,
          ease: 2.5,
          reps: 0,
          lapses: 0,
          learningStep: 0,
        };
      }
      if (mod === 1) {
        // Em aprendizado (vencimento hoje, mesmo dia).
        return {
          deckId: deck.id,
          front: card.front,
          back: card.back,
          state: 'learning',
          dueDate: dayKeyToUtc(todayKey),
          interval: 0,
          ease: 2.5,
          reps: 0,
          lapses: 0,
          learningStep: 0,
        };
      }
      if (mod === 2) {
        // Vencidos no passado.
        return {
          deckId: deck.id,
          front: card.front,
          back: card.back,
          state: 'review',
          dueDate: dayKeyToUtc(addDaysToKey(todayKey, -(i % 3) - 1)),
          interval: 2 + (i % 5),
          ease: 2.5,
          reps: 3,
          lapses: 0,
          learningStep: 0,
        };
      }
      // Revisão vencendo hoje.
      return {
        deckId: deck.id,
        front: card.front,
        back: card.back,
        state: 'review',
        dueDate: dayKeyToUtc(todayKey),
        interval: 5 + (i % 7),
        ease: 2.4,
        reps: 4,
        lapses: 1,
        learningStep: 0,
      };
    });

    // Cada cartão vem de uma Note 'basic' (modelo do Anki).
    for (const card of cards) {
      const note = await prisma.note.create({
        data: {
          deckId: deck.id,
          type: 'basic',
          fields: { front: card.front, back: card.back },
        },
      });
      await prisma.card.create({ data: { ...card, noteId: note.id, ordinal: 0 } });
    }
    totalCards += cards.length;
  }

  // Blocos de estudo de exemplo (weekly, ancorados na semana atual): um já
  // concluído hoje e outro pendente amanhã, exibidos no time-grid semanal.
  await prisma.scheduledEvent.deleteMany({
    where: { userId: user.id, kind: 'study' },
  });

  await prisma.scheduledEvent.createMany({
    data: [
      {
        userId: user.id,
        title: 'Estudar vocabulário',
        description: 'Bloco de inglês',
        color: '#1c7ed6',
        startDate: dayKeyToUtc(todayKey),
        startMinutes: 8 * 60,
        endMinutes: 9 * 60,
        frequency: 'weekly',
        repeatUntil: null,
        kind: 'study',
        deckId: deckIds[0] ?? null,
        doneAt: dayKeyToUtc(todayKey),
      },
      {
        userId: user.id,
        title: 'Revisar Biologia',
        description: 'Conceitos de biologia celular',
        color: '#239a3b',
        startDate: dayKeyToUtc(addDaysToKey(todayKey, 1)),
        startMinutes: 19 * 60,
        endMinutes: 20 * 60 + 30,
        frequency: 'weekly',
        repeatUntil: null,
        kind: 'study',
        deckId: deckIds[1] ?? null,
        doneAt: null,
      },
    ],
  });

  console.log(`Seed concluído: usuário ${email} / ${password}`);
  console.log(`Hábitos: ${HABITS.length} · Logs inseridos: ${totalLogs} · Eventos: 3 · Blocos de estudo: 2`);
  console.log(`Decks: ${DECKS.length} · Cartões: ${totalCards}`);
}

main()
  .catch((err) => {
    console.error('Falha no seed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
