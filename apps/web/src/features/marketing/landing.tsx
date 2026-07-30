'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Bot,
  GitBranch,
  Github,
  KanbanSquare,
  MessageSquare,
  Sparkles,
  Users,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/shared/logo';
import { ThemeToggle } from '@/components/shared/theme-toggle';

const FEATURES = [
  {
    icon: KanbanSquare,
    title: 'Linear-grade kanban',
    description:
      'A drag-and-drop board that feels instant. Optimistic updates, fractional ordering and buttery animations.',
  },
  {
    icon: Bot,
    title: 'AI project copilot',
    description:
      'Generate plans, sprints, READMEs, changelogs and release notes grounded in your real project data.',
  },
  {
    icon: Github,
    title: 'GitHub, integrated',
    description:
      'Connect repositories to projects. Commits, pull requests, issues and contribution graphs — in context.',
  },
  {
    icon: MessageSquare,
    title: 'Realtime everything',
    description:
      'Team chat with typing indicators and seen status. Boards and notifications update live over websockets.',
  },
  {
    icon: BarChart3,
    title: 'Analytics that matter',
    description:
      'Burn-down, velocity, team productivity and AI-detected delivery risks. Know before it slips.',
  },
  {
    icon: Users,
    title: 'Built for teams',
    description:
      'Granular project roles, email invitations, mentions, activity history and a full admin panel.',
  },
];

const AI_CAPABILITIES = [
  'Generate project plan',
  'Plan the next sprint',
  'Write the README',
  'Draft release notes',
  'Summarize meeting notes',
  'Suggest task priorities',
  'Predict delivery delays',
  'Generate test cases',
];

const fadeUp = {
  initial: { opacity: 0, y: 16 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-80px' },
  transition: { duration: 0.5, ease: 'easeOut' as const },
};

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Nav */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-lg">
        <div className="container flex h-14 items-center justify-between">
          <Logo />
          <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
            <a href="#features" className="transition-colors hover:text-foreground">
              Features
            </a>
            <a href="#ai" className="transition-colors hover:text-foreground">
              AI Assistant
            </a>
            <a href="#workflow" className="transition-colors hover:text-foreground">
              Workflow
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="sm" asChild>
              <Link href="/login">Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/register">
                Get started <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.15),transparent_55%)]"
        />
        <div className="container relative flex flex-col items-center py-24 text-center md:py-36">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="mb-6 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            AI-powered project management, built for developers
          </motion.div>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.05 }}
            className="max-w-3xl text-balance text-4xl font-bold tracking-tight md:text-6xl"
          >
            Ship faster with a workspace that <span className="text-gradient">thinks with you</span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.12 }}
            className="mt-6 max-w-xl text-balance text-base text-muted-foreground md:text-lg"
          >
            DevFlow AI unifies projects, kanban, team chat and GitHub — then layers AI on top to
            plan sprints, write docs and predict delays before they happen.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Button size="lg" asChild>
              <Link href="/register">
                Start free <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild>
              <Link href="/login">
                <Github className="h-4 w-4" /> Continue with GitHub
              </Link>
            </Button>
          </motion.div>

          {/* Product mock */}
          <motion.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="glow mt-16 w-full max-w-4xl rounded-xl border bg-card p-2 shadow-2xl"
          >
            <div className="rounded-lg border bg-background p-4">
              <div className="mb-4 flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-yellow-500/70" />
                <span className="h-2.5 w-2.5 rounded-full bg-green-500/70" />
                <span className="ml-3 text-xs text-muted-foreground">devflow.ai / apollo-redesign</span>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {[
                  { label: 'Todo', color: '#94a3b8', cards: ['Billing integration', 'Load testing @ 10k'] },
                  { label: 'In Progress', color: '#f59e0b', cards: ['AI sprint generation', 'Safari avatar bug'] },
                  { label: 'Review', color: '#8b5cf6', cards: ['Realtime notifications'] },
                  { label: 'Completed', color: '#22c55e', cards: ['OAuth sign-in', 'Kanban drag polish'] },
                ].map((column) => (
                  <div key={column.label} className="rounded-lg bg-muted/40 p-2 text-left">
                    <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-medium text-muted-foreground">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: column.color }} />
                      {column.label}
                    </div>
                    <div className="space-y-2">
                      {column.cards.map((card) => (
                        <div key={card} className="rounded-md border bg-card p-2 text-xs shadow-sm">
                          {card}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t py-24">
        <div className="container">
          <motion.div {...fadeUp} className="mx-auto mb-14 max-w-xl text-center">
            <h2 className="text-3xl font-bold tracking-tight">Everything your team ships with</h2>
            <p className="mt-3 text-muted-foreground">
              One workspace for planning, building and shipping — no tab-switching tax.
            </p>
          </motion.div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <motion.div
                key={feature.title}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: index * 0.05 }}
                className="group rounded-xl border bg-card p-6 shadow-sm transition-shadow hover:shadow-md"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary transition-transform group-hover:scale-110">
                  <feature.icon className="h-5 w-5" />
                </div>
                <h3 className="mb-1.5 font-semibold">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* AI section */}
      <section id="ai" className="border-t bg-muted/20 py-24">
        <div className="container grid items-center gap-12 lg:grid-cols-2">
          <motion.div {...fadeUp}>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs text-primary">
              <Bot className="h-3.5 w-3.5" /> DevFlow Assistant
            </div>
            <h2 className="text-3xl font-bold tracking-tight">
              An AI teammate that knows your project
            </h2>
            <p className="mt-4 text-muted-foreground">
              The assistant reads your live board — tasks, deadlines, velocity, activity — and turns
              it into plans, docs and decisions. Apply a generated sprint to your board in one
              click.
            </p>
            <div className="mt-6 grid grid-cols-2 gap-2">
              {AI_CAPABILITIES.map((capability) => (
                <div key={capability} className="flex items-center gap-2 text-sm">
                  <Zap className="h-3.5 w-3.5 shrink-0 text-primary" />
                  {capability}
                </div>
              ))}
            </div>
          </motion.div>
          <motion.div {...fadeUp} className="rounded-xl border bg-card p-5 shadow-lg">
            <div className="mb-3 flex items-center gap-2 text-sm font-medium">
              <Bot className="h-4 w-4 text-primary" /> Sprint plan · Apollo Redesign
            </div>
            <div className="space-y-3 text-sm">
              <div className="rounded-lg bg-muted/60 p-3">
                <p className="font-medium">Sprint 14 — “Checkout polish”</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Goal: Ship the redesigned checkout with zero regression on conversion.
                </p>
              </div>
              {[
                { title: 'Implement one-click Apple Pay', tag: 'URGENT', color: '#ef4444' },
                { title: 'A/B test new address form', tag: 'HIGH', color: '#f59e0b' },
                { title: 'Instrument funnel analytics', tag: 'MEDIUM', color: '#3b82f6' },
              ].map((task) => (
                <div key={task.title} className="flex items-center justify-between rounded-lg border p-3">
                  <span>{task.title}</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{ color: task.color, backgroundColor: `${task.color}1f` }}
                  >
                    {task.tag}
                  </span>
                </div>
              ))}
              <Button className="w-full" size="sm">
                <Sparkles className="h-3.5 w-3.5" /> Apply sprint to board
              </Button>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Workflow */}
      <section id="workflow" className="border-t py-24">
        <div className="container">
          <motion.div {...fadeUp} className="mx-auto mb-14 max-w-xl text-center">
            <h2 className="text-3xl font-bold tracking-tight">From idea to release</h2>
            <p className="mt-3 text-muted-foreground">A workflow that mirrors how developers actually work.</p>
          </motion.div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                icon: GitBranch,
                step: '01',
                title: 'Connect & plan',
                description: 'Link GitHub repos, invite the team, let AI draft the project plan.',
              },
              {
                icon: KanbanSquare,
                step: '02',
                title: 'Build in flow',
                description: 'Drag tasks across the board while chat, mentions and updates stay live.',
              },
              {
                icon: Sparkles,
                step: '03',
                title: 'Ship with confidence',
                description: 'Velocity charts and AI risk predictions keep every release on track.',
              },
            ].map((item, index) => (
              <motion.div
                key={item.step}
                {...fadeUp}
                transition={{ ...fadeUp.transition, delay: index * 0.08 }}
                className="relative rounded-xl border bg-card p-6"
              >
                <span className="absolute right-5 top-4 font-mono text-3xl font-bold text-muted/60">
                  {item.step}
                </span>
                <item.icon className="mb-4 h-6 w-6 text-primary" />
                <h3 className="mb-1.5 font-semibold">{item.title}</h3>
                <p className="text-sm text-muted-foreground">{item.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="border-t py-24">
        <div className="container">
          <motion.div
            {...fadeUp}
            className="relative overflow-hidden rounded-2xl border bg-gradient-to-br from-indigo-600 to-violet-700 px-8 py-16 text-center text-white shadow-xl"
          >
            <h2 className="text-3xl font-bold tracking-tight">Start shipping with DevFlow AI</h2>
            <p className="mx-auto mt-3 max-w-md text-white/80">
              Free while in beta. Set up your first project in under two minutes.
            </p>
            <Button size="lg" variant="secondary" className="mt-8" asChild>
              <Link href="/register">
                Create your workspace <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </motion.div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t py-10">
        <div className="container flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground md:flex-row">
          <Logo />
          <p>© {new Date().getFullYear()} DevFlow AI. Built for developers, by developers.</p>
          <div className="flex gap-4">
            <a href="#features" className="hover:text-foreground">
              Features
            </a>
            <a href="#ai" className="hover:text-foreground">
              AI
            </a>
            <Link href="/login" className="hover:text-foreground">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
