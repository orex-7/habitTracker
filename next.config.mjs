/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Não empacota o Prisma Client/engines no bundle do servidor (necessário no deploy).
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client', 'prisma'],
  },
};

export default nextConfig;
