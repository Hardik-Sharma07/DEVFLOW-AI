import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { Providers } from './providers';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: {
    default: 'DevFlow AI — AI-Powered Project Management for Developers',
    template: '%s · DevFlow AI',
  },
  description:
    'Manage projects, tasks, teams and GitHub repositories while AI automates planning, documentation, sprints and insights.',
  keywords: ['project management', 'developers', 'AI', 'kanban', 'github', 'sprints'],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${jetbrainsMono.variable} font-sans`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
