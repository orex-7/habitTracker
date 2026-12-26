import type { NextAuthConfig } from 'next-auth';

/**
 * Configuração base (edge-safe): páginas, callbacks de sessão e proteção
 * via middleware. Providers/DB ficam em `auth.ts` (runtime Node).
 */
export const authConfig = {
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
  },
  providers: [],
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = Boolean(auth?.user);
      const isAppRoute = /^\/(habits|calendar|study)/.test(request.nextUrl.pathname);
      if (isAppRoute) return isLoggedIn;
      return true;
    },
    jwt({ token, user }) {
      if (user) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.id && session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
