import NextAuth from 'next-auth';
import { authConfig } from './auth.config';

// Middleware roda no edge: usa apenas a config base (sem Prisma/bcrypt).
export default NextAuth(authConfig).auth;

export const config = {
  matcher: ['/habits/:path*', '/calendar/:path*', '/study/:path*'],
};
