import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Hábitos',
  description: 'Acompanhe seus hábitos diários em um heatmap estilo GitHub.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-full bg-ink-950 text-ink-100 antialiased">{children}</body>
    </html>
  );
}
