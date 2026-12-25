import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { AuthForm } from './AuthForm';

export default async function LoginPage() {
  const session = await auth();
  if (session?.user) redirect('/habits');

  return (
    <div className="flex min-h-screen items-center justify-center bg-ink-950 p-4">
      <AuthForm />
    </div>
  );
}
