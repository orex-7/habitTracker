import Link from 'next/link';
import { HabitForm } from '@/components/habits/HabitForm';
import { createHabit } from '../actions';

export default function NewHabitPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Link href="/habits" className="text-sm text-ink-400 hover:text-ink-100">
          ← Hábitos
        </Link>
        <h1 className="text-xl font-semibold">Novo hábito</h1>
      </div>
      <HabitForm action={createHabit} submitLabel="Criar hábito" />
    </div>
  );
}
