import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mesa RV • Planilha Operacional',
  description: 'Controle de Envios, Vencimentos Futuros e Opções - Mesa RV',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Outfit:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
