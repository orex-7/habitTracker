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

  console.log(`Seed concluído: usuário ${email} / ${password}`);
  console.log(`Hábitos: ${HABITS.length} · Logs inseridos: ${totalLogs}`);
}

main()
  .catch((err) => {
    console.error('Falha no seed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
