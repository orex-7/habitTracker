'use server';

import bcrypt from 'bcryptjs';
import { AuthError } from 'next-auth';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { signIn } from '@/auth';

const registerSchema = z.object({
  name: z.string().trim().max(60).optional(),
  email: z.string().email(),
  password: z.string().min(8, 'Senha deve ter ao menos 8 caracteres').max(128),
});

export interface AuthFormState {
  error?: string;
}

/** Registra um usuário e já faz login. Redireciona em caso de sucesso. */
export async function registerAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = registerSchema.safeParse({
    name: formData.get('name') ?? undefined,
    email: formData.get('email'),
    password: formData.get('password'),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Dados inválidos' };
  }

  const { email, password, name } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { error: 'E-mail já cadastrado' };
  }

  await prisma.user.create({
    data: { email, name: name ?? null, passwordHash: await bcrypt.hash(password, 10) },
  });

  try {
    await signIn('credentials', { email, password, redirectTo: '/habits' });
  } catch (err) {
    if (err instanceof AuthError) return { error: 'Falha ao entrar após registrar' };
    throw err; // redirect do Next é lançado como exceção
  }
  return {};
}

/** Faz login com credenciais. */
export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  try {
    await signIn('credentials', {
      email: formData.get('email'),
      password: formData.get('password'),
      redirectTo: '/habits',
    });
  } catch (err) {
    if (err instanceof AuthError) return { error: 'Credenciais inválidas' };
    throw err;
  }
  return {};
}
