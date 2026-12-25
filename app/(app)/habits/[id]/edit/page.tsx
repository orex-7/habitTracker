import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { getCurrentUserId } from '@/lib/auth';
import { HabitForm } from '@/components/habits/HabitForm';
import { updateHabit } from '../../actions';

export const dynamic = 'force-dynamic';

export default async function EditHabitPage({ params }: { params: { id: string } }) {
  const userId = await getCurrentUserId();
  const habit = await prisma.habit.findFirst({ where: { id: params.id, userId } });

  if (!habit) notFound();

  const action = updateHabit.bind(null, habit.id);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href="/habits" className="text-sm text-ink-400 hover:text-ink-100">
          ← Hábitos
        </Link>
        <h1 className="text-xl font-semibold">Editar hábito</h1>
      </div>
      <HabitForm
        action={action}
        initial={{
          name: habit.name,
          color: habit.color,
          icon: habit.icon,
          targetFrequency: habit.targetFrequency,
          dailyTarget: habit.dailyTarget,
        }}
        submitLabel="Salvar alterações"
      />
    </div>
  );
}
