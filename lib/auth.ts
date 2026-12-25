import { auth } from '@/auth';

/**
 * Id do usuário autenticado. Lança se não houver sessão — as Server Actions e
 * páginas sob `(app)` só são alcançadas após o middleware exigir login.
 */
export async function getCurrentUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) {
    throw new Error('Usuário não autenticado');
  }
  return id;
}
