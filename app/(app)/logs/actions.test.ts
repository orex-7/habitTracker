import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { localDayToDate, toDayKey } from '@/lib/dates';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// Evita carregar o runtime do Auth.js/Next no ambiente de teste.
vi.mock('@/lib/auth', () => ({
  getCurrentUserId: async () => {
    const user = await prisma.user.findFirstOrThrow();
    return user.id;
  },
}));

const { upsertLog } = await import('@/app/(app)/logs/actions');

/**
 * Teste de integração contra o banco de dados configurado em DATABASE_URL.
 * Só roda quando há um Postgres acessível (ex.: ambiente local com banco
 * subido ou CI com serviço). Sem banco, o suite é ignorado.
 */
const hasDatabase =
  !!process.env.DATABASE_URL &&
  /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL);

let habitId: string;
let userId: string;

describe.skipIf(!hasDatabase)('upsertLog (integração)', () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirstOrThrow();
    userId = user.id;
    const habit = await prisma.habit.create({
      data: { userId, name: 'Teste Upsert', dailyTarget: 5, targetFrequency: 'daily' },
    });
    habitId = habit.id;
  });

  afterAll(async () => {
    await prisma.habit.delete({ where: { id: habitId } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('cria log com data normalizada e depois atualiza o mesmo dia', async () => {
    const day = '2026-02-10';

    const first = await upsertLog({ habitId, date: day, value: 3 });
    expect(first.ok).toBe(true);

    const created = await prisma.habitLog.findUnique({
      where: { habitId_date: { habitId, date: localDayToDate(day) } },
    });
    expect(created?.value).toBe(3);
    expect(toDayKey(created!.date)).toBe(day);

    const second = await upsertLog({ habitId, date: day, value: 5 });
    expect(second.ok).toBe(true);

    const logs = await prisma.habitLog.findMany({
      where: { habitId, date: localDayToDate(day) },
    });
    expect(logs).toHaveLength(1); // upsert não duplica
    expect(logs[0]?.value).toBe(5);
  });

  it('remove o log quando value = 0', async () => {
    const day = '2026-02-11';
    await upsertLog({ habitId, date: day, value: 2 });
    await upsertLog({ habitId, date: day, value: 0 });

    const logs = await prisma.habitLog.findMany({
      where: { habitId, date: localDayToDate(day) },
    });
    expect(logs).toHaveLength(0);
  });

  it('rejeita dados inválidos', async () => {
    const res = await upsertLog({ habitId, date: '10/02/2026', value: 1 });
    expect(res.ok).toBe(false);
  });
});
