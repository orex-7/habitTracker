import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Constância',
  description: 'Acompanhe hábitos, estudo e rotina em um heatmap estilo GitHub.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-full bg-ink-950 text-ink-100 antialiased">{children}</body>
    </html>
  );
}
