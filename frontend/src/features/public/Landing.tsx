import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight, BellOff, Brain, CalendarCheck, Check, Clock, Compass, Eye, Flag, GraduationCap, Infinity as InfinityIcon,
  Lock, Mountain, Puzzle, Repeat, ShieldCheck, Smartphone, Sparkles, Target, Timer, UserX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_NAME, Logo, LogoMark, TAGLINE } from "@/components/layout/Shared";
import { cn } from "@/lib/utils";

/** Subtle fade-in when a block scrolls into view (disabled for people who prefer reduced motion). */
function Reveal({ children, className, delay = 0, as = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" }) {
  const reduce = useReducedMotion();
  if (reduce) return as === "li" ? <li className={className}>{children}</li> : <div className={className}>{children}</div>;
  const props = {
    className,
    initial: { opacity: 0, y: 14 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-60px" },
    transition: { duration: 0.6, ease: "easeOut" as const, delay },
  };
  return as === "li" ? <motion.li {...props}>{children}</motion.li> : <motion.div {...props}>{children}</motion.div>;
}

const JOURNEY = [
  { title: "Awareness", text: "See where your time and attention actually go.", icon: Eye },
  { title: "Purpose", text: "Name what matters and why it matters to you.", icon: Compass },
  { title: "Planning", text: "Turn it into three priorities for today.", icon: CalendarCheck },
  { title: "Action", text: "Start small. Two minutes counts.", icon: ArrowRight },
  { title: "Focus", text: "Protect a block of time for one thing.", icon: Timer },
  { title: "Consistency", text: "Show up again, especially after a miss.", icon: Repeat },
  { title: "Mastery", text: "Practice, test yourself, and grow real skill.", icon: Mountain },
];

const FEATURES = [
  {
    icon: Timer,
    title: "Deep focus that respects attention",
    text: "One intention, one timer, a calm screen. Log a distraction in a tap and come back - no judgement. We show time in focus sessions, never pretend a timer measures concentration.",
  },
  {
    icon: Repeat,
    title: "Habits built on consistency and recovery",
    text: "No shame streaks. We track how often you show up and how quickly you return after a missed day, with a two-minute version for hard days.",
  },
  {
    icon: Flag,
    title: "From life vision to today's action",
    text: "Connect a long-term vision to yearly goals, milestones, this week's outcome and the one task worth doing next.",
  },
  {
    icon: Clock,
    title: "Honest time awareness",
    text: "See where the day went, rated by your own values. Rest, family and fun are part of a good life - nothing is labelled \"wasted\".",
  },
  {
    icon: GraduationCap,
    title: "A skill academy with real practice",
    text: "Roadmaps built on exercises, projects and self-assessment - not passive watching. Progress means you can actually do the thing.",
  },
  {
    icon: Brain,
    title: "A coach that works without AI",
    text: "Clear, rule-based suggestions from your own data, each with the observation and reason behind it. An AI model is optional, never required.",
  },
];

const NEVER = [
  { icon: InfinityIcon, text: "No infinite scroll or feeds designed to keep you here." },
  { icon: BellOff, text: "No fake urgency, no engagement notifications. Reminders respect quiet hours and a daily cap." },
  { icon: Lock, text: "We never sell your data or use it for advertising." },
  { icon: UserX, text: "No shame, no guilt, no broken-streak punishments." },
  { icon: ShieldCheck, text: "Private by default. Your goals, habits and journal are visible only to you." },
];

const PLATFORM = [
  { icon: Check, title: "Web app + installable PWA", text: "Works in any modern browser today, on desktop and phone. Install it to your home screen.", status: "Available" },
  { icon: Puzzle, title: "Browser extension", text: "Blocks the websites on your distraction list during focus. Apps and activities are tracked for awareness only.", status: "Available" },
  { icon: Smartphone, title: "Native mobile and desktop apps", text: "On the roadmap. We will not promise app blocking until it truly works.", status: "Roadmap" },
];

/** A calm, static preview of the "Today" screen (made of tokens - no screenshots). */
function TodayPreview() {
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-sm">
      <div className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-accent-soft/60 blur-2xl" />
      <div className="rounded-3xl border border-border bg-surface p-5 shadow-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Today</p>
        <p className="mt-1 font-display text-xl font-semibold">Finish the chapter draft</p>
        <div className="mt-4 flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
          <svg viewBox="0 0 48 48" className="size-14 shrink-0 -rotate-90">
            <circle cx="24" cy="24" r="20" fill="none" strokeWidth="5" className="stroke-border" />
            <circle cx="24" cy="24" r="20" fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray="125.6" strokeDashoffset="45" className="stroke-accent" />
          </svg>
          <div>
            <p className="text-sm font-semibold">Deep focus</p>
            <p className="text-sm text-muted">50 of 90 min planned</p>
          </div>
        </div>
        <ul className="mt-4 space-y-2.5 text-sm">
          {[
            { t: "Outline section 3", done: true },
            { t: "Write 500 words", done: false },
            { t: "Read for 20 minutes", done: false },
          ].map((x) => (
            <li key={x.t} className="flex items-center gap-2.5">
              <span className={cn("flex size-5 items-center justify-center rounded-full border", x.done ? "border-accent bg-accent text-accent-fg" : "border-border")}>
                {x.done && <Check className="size-3" />}
              </span>
              <span className={cn(x.done && "text-muted line-through")}>{x.t}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-spark-soft px-3 py-2 text-sm">
          <Sparkles className="size-4 text-spark" />
          <span>Two-minute version counts. Showing up is the habit.</span>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  const year = new Date().getFullYear();
  return (
    <div className="min-h-dvh bg-bg text-fg">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:p-2">
        Skip to content
      </a>

      <header className="sticky top-0 z-30 border-b border-border/60 bg-bg/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Logo />
          <nav aria-label="Account" className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/login">Sign in</Link>
            </Button>
            <Button asChild variant="accent" size="sm">
              <Link to="/register">Start free</Link>
            </Button>
          </nav>
        </div>
      </header>

      <main id="content">
        {/* ---------------- hero */}
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-14 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:pb-24">
          <Reveal>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">
              <LogoMark className="size-4" /> {APP_NAME}
            </p>
            <h1 className="font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">{TAGLINE}</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
              A calm personal-growth system for goals, planning, deep focus, habits, time and skills. Built to help you do
              what matters - and then get out of your way.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild variant="accent" size="lg">
                <Link to="/register">
                  Start free <ArrowRight />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link to="/login">Sign in</Link>
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted">Core features are free forever. No credit card. Private by default.</p>
          </Reveal>
          <Reveal delay={0.15}>
            <TodayPreview />
          </Reveal>
        </section>

        {/* ---------------- journey */}
        <section aria-labelledby="journey-title" className="border-y border-border bg-surface">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
            <Reveal className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">The path</p>
              <h2 id="journey-title" className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                Growth is a path, not a sprint.
              </h2>
              <p className="mt-3 text-muted">
                Every part of {APP_NAME} serves one quiet progression. Start wherever you are - there is no wrong first step.
              </p>
            </Reveal>
            <ol className="relative mt-12 grid gap-8 lg:grid-cols-7 lg:gap-4">
              <span aria-hidden className="absolute bottom-4 left-5 top-4 w-px bg-border lg:bottom-auto lg:left-[7%] lg:right-[7%] lg:top-5 lg:h-px lg:w-auto" />
              {JOURNEY.map((s, i) => (
                <Reveal as="li" key={s.title} delay={i * 0.06} className="relative flex gap-4 lg:flex-col lg:items-center lg:text-center">
                    <span className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-bg text-accent-strong shadow-sm">
                      <s.icon className="size-4" aria-hidden />
                    </span>
                    <div>
                      <p className="text-xs font-semibold tabular text-muted">0{i + 1}</p>
                      <h3 className="font-display text-lg font-semibold">{s.title}</h3>
                      <p className="mt-1 text-sm leading-relaxed text-muted">{s.text}</p>
                    </div>
                </Reveal>
              ))}
            </ol>
          </div>
        </section>

        {/* ---------------- features */}
        <section aria-labelledby="features-title" className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
          <Reveal className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">What's inside</p>
            <h2 id="features-title" className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Tools that serve you, not your screen time.
            </h2>
          </Reveal>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal key={f.title} delay={(i % 3) * 0.08}>
                <article className="h-full rounded-3xl border border-border bg-surface p-6">
                  <span className="flex size-11 items-center justify-center rounded-2xl bg-accent-soft text-accent-strong">
                    <f.icon className="size-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.text}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------------- never */}
        <section aria-labelledby="never-title" className="bg-surface-2/60">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:py-20 lg:grid-cols-[1fr_1.3fr]">
            <Reveal>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">Our promise</p>
              <h2 id="never-title" className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
                What we will never do.
              </h2>
              <p className="mt-3 text-muted">
                An app about attention should not compete for yours. These are product rules, not marketing lines.
              </p>
            </Reveal>
            <ul className="space-y-3">
              {NEVER.map((n, i) => (
                <Reveal as="li" key={n.text} delay={i * 0.05} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
                      <n.icon className="size-4" aria-hidden />
                    </span>
                    <p className="pt-1.5 text-[15px]">{n.text}</p>
                </Reveal>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------------- platform honesty */}
        <section aria-labelledby="platform-title" className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <Reveal className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-strong">Where it runs</p>
            <h2 id="platform-title" className="mt-2 font-display text-3xl font-semibold tracking-tight sm:text-4xl">
              Honest about what works today.
            </h2>
          </Reveal>
          <div className="mt-8 grid gap-4 md:grid-cols-3">
            {PLATFORM.map((p, i) => (
              <Reveal key={p.title} delay={i * 0.08}>
                <div className="h-full rounded-3xl border border-border bg-surface p-6">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex size-10 items-center justify-center rounded-2xl bg-surface-2 text-fg">
                      <p.icon className="size-5" aria-hidden />
                    </span>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                      p.status === "Available" ? "bg-success-soft text-success" : "bg-info-soft text-info")}>
                      {p.status}
                    </span>
                  </div>
                  <h3 className="mt-4 font-semibold">{p.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{p.text}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>

        {/* ---------------- final CTA */}
        <section className="mx-auto max-w-6xl px-4 pb-20">
          <Reveal>
            <div className="relative overflow-hidden rounded-[2rem] bg-accent px-6 py-12 text-center text-accent-fg sm:px-12 sm:py-16">
              <Target aria-hidden className="absolute -right-6 -top-6 size-40 opacity-10" />
              <h2 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Start with one small step.</h2>
              <p className="mx-auto mt-3 max-w-lg opacity-90">
                Five short questions, a starter plan, and your first focus session. You can change everything later.
              </p>
              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild size="lg" className="bg-bg text-fg hover:opacity-90">
                  <Link to="/register">Start free <ArrowRight /></Link>
                </Button>
                <Button asChild size="lg" variant="ghost" className="text-accent-fg hover:bg-white/10">
                  <Link to="/login">I already have an account</Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Logo />
            <p className="mt-2 text-sm text-muted">{TAGLINE}</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link to="/register" className="hover:text-fg">Create account</Link>
            <Link to="/login" className="hover:text-fg">Sign in</Link>
            <Link to="/forgot-password" className="hover:text-fg">Forgot password</Link>
          </nav>
        </div>
        <p className="mx-auto max-w-6xl px-4 pb-8 text-xs text-muted">
          No ads. No data sales. &copy; {year} {APP_NAME}.
        </p>
      </footer>
    </div>
  );
}
