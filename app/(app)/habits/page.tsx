import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { HabitCard } from '@/components/habits/HabitCard';

export const dynamic = 'force-dynamic';

export default async function HabitsPage() {
  const userId = await getCurrentUserId();

  const habits = await prisma.habit.findMany({
    where: { userId },
    orderBy: [{ archivedAt: 'asc' }, { createdAt: 'desc' }],
  });

  const active = habits.filter((h) => h.archivedAt === null);
  const archived = habits.filter((h) => h.archivedAt !== null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Meus hábitos</h1>
        <Link
          href="/habits/new"
          className="rounded bg-heat-3 px-3 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
        >
          Novo hábito
        </Link>
      </div>

      {active.length === 0 ? (
        <p className="rounded-lg border border-dashed border-ink-600 p-6 text-center text-ink-400">
          Nenhum hábito ativo. Crie o primeiro em “Novo hábito”.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {active.map((habit) => (
            <li key={habit.id}>
              <HabitCard habit={habit} />
            </li>
          ))}
        </ul>
      )}

      {archived.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium uppercase tracking-wide text-ink-400">
            Arquivados
          </h2>
          <ul className="flex flex-col gap-3">
            {archived.map((habit) => (
              <li key={habit.id}>
                <HabitCard habit={habit} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
