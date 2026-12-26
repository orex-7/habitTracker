import Link from 'next/link';

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-6 p-8">
      <h1 className="text-3xl font-semibold">Constância</h1>
      <p className="text-ink-400">
        Registre hábitos, estude com flashcards e organize sua rotina — visualize tudo ao longo do
        tempo.
      </p>
      <div className="flex gap-3">
        <Link
          href="/habits"
          className="rounded bg-heat-3 px-4 py-2 text-sm font-medium text-ink-950 hover:bg-heat-4"
        >
          Meus hábitos
        </Link>
        <Link
          href="/study"
          className="rounded border border-ink-600 px-4 py-2 text-sm font-medium text-ink-100 hover:bg-ink-800"
        >
          Estudo
        </Link>
        <Link
          href="/calendar"
          className="rounded border border-ink-600 px-4 py-2 text-sm font-medium text-ink-100 hover:bg-ink-800"
        >
          Calendário
        </Link>
      </div>
    </main>
  );
}
