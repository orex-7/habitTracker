import Link from 'next/link';
import { SignOutButton } from '@/components/SignOutButton';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-4xl flex-col">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ink-800 bg-ink-900 px-4 py-3">
        <Link href="/" className="font-semibold text-ink-100">
          Constância
        </Link>
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <Link href="/habits" className="text-ink-300 hover:text-ink-100">
            Hábitos
          </Link>
          <Link href="/calendar" className="text-ink-300 hover:text-ink-100">
            Calendário
          </Link>
          <Link href="/study" className="text-ink-300 hover:text-ink-100">
            Estudo
          </Link>
          <SignOutButton />
        </nav>
      </header>
      <main className="flex-1 p-4">{children}</main>
    </div>
  );
}
