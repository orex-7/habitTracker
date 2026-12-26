import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { prisma } from '@/lib/db';
import { toDayKey } from '@/lib/dates';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

// Evita carregar o runtime do Auth.js/Next no ambiente de teste.
vi.mock('@/lib/auth', () => ({
  getCurrentUserId: async () => {
    const user = await prisma.user.findFirstOrThrow();
    return user.id;
  },
}));

const { createEvent, updateEvent, deleteEvent } = await import('@/app/(app)/calendar/actions');

/** Só roda com Postgres acessível (mesma estratégia de logs/actions.test.ts). */
const hasDatabase =
  !!process.env.DATABASE_URL && /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL);

let userId: string;
let otherId: string;
const created: string[] = [];

describe.skipIf(!hasDatabase)('calendar actions (integração)', () => {
  beforeAll(async () => {
    const user = await prisma.user.findFirstOrThrow();
    userId = user.id;
    const other = await prisma.user.create({
      data: { email: `cal-other-${Date.now()}@test.dev` },
    });
    otherId = other.id;
  });

  afterAll(async () => {
    await prisma.scheduledEvent.deleteMany({ where: { id: { in: created } } }).catch(() => {});
    await prisma.user.delete({ where: { id: otherId } }).catch(() => {});
    await prisma.$disconnect();
  });

  it('cria evento normalizando data (UTC midnight)', async () => {
    const res = await createEvent({
      title: 'Consulta',
      startDate: '2026-03-10',
      startMinutes: 540,
      endMinutes: 600,
      frequency: 'none',
    });
    expect(res.ok).toBe(true);
    created.push(res.id!);

    const row = await prisma.scheduledEvent.findUnique({ where: { id: res.id! } });
    expect(row?.userId).toBe(userId);
    expect(toDayKey(row!.startDate)).toBe('2026-03-10');
    expect(row?.startMinutes).toBe(540);
  });

  it('rejeita dados inválidos', async () => {
    const res = await createEvent({ title: '', startDate: '2026-03-10' });
    expect(res.ok).toBe(false);
  });

  it('atualiza e exclui filtrando por userId', async () => {
    const res = await createEvent({ title: 'Weekly', startDate: '2026-04-01', frequency: 'weekly' });
    created.push(res.id!);

    const upd = await updateEvent(res.id!, {
      title: 'Weekly 2',
      startDate: '2026-04-01',
      frequency: 'daily',
    });
    expect(upd.ok).toBe(true);
    const row = await prisma.scheduledEvent.findUnique({ where: { id: res.id! } });
    expect(row?.title).toBe('Weekly 2');
    expect(row?.frequency).toBe('daily');

    const del = await deleteEvent(res.id!);
    expect(del.ok).toBe(true);
    expect(await prisma.scheduledEvent.findUnique({ where: { id: res.id! } })).toBeNull();
  });

  it('isola por usuário: outro usuário não consegue excluir', async () => {
    const res = await createEvent({ title: 'Privado', startDate: '2026-05-01', frequency: 'none' });
    created.push(res.id!);

    // Simula outro usuário reescrevendo a linha para outro dono não é o caso;
    // aqui garantimos que deleteMany por id+userId não afeta dono diferente.
    const foreign = await prisma.scheduledEvent.create({
      data: {
        userId: otherId,
        title: 'De outro',
        startDate: new Date(Date.UTC(2026, 4, 2)),
        frequency: 'none',
      },
    });
    created.push(foreign.id);

    const del = await deleteEvent(foreign.id);
    expect(del.ok).toBe(false); // pertence a outro usuário
  });
});
