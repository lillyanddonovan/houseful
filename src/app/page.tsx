import Link from "next/link";
import {
  ArrowRight,
  Check,
  CheckCheck,
  Heart,
  House,
  ListChecks,
  Scale,
  Sparkles,
  Star,
  Users,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { AvatarStack, Badge, ButtonLink, Card } from "@/components/ui";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const paletteMembers = [
  {
    id: "preview-you",
    household_id: "preview",
    user_id: "preview-you",
    display_name: "You",
    emoji: "🌿",
    color: "#628B8D",
    role: "adult" as const,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "preview-sam",
    household_id: "preview",
    user_id: "preview-sam",
    display_name: "Sam",
    emoji: "🌞",
    color: "#C49552",
    role: "adult" as const,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "preview-ada",
    household_id: "preview",
    user_id: null,
    display_name: "Ada",
    emoji: "🍋",
    color: "#B86B55",
    role: "child" as const,
    created_at: "2026-01-01T00:00:00.000Z",
  },
];

const mockTasks = [
  {
    title: "Wipe down the kitchen benches",
    category: "Kitchen",
    emoji: "🍋",
    points: 10,
    who: "You",
    due: "Today",
  },
  {
    title: "Fold and put away laundry",
    category: "Laundry",
    emoji: "🧺",
    points: 20,
    who: "Sam",
    due: "Tomorrow",
  },
  {
    title: "Water the balcony plants",
    category: "Garden",
    emoji: "🌿",
    points: 5,
    who: "Ada",
    due: "Anytime",
  },
];

function Section({
  eyebrow,
  title,
  description,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={className}>
      <div className="mx-auto max-w-5xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-teal">
          {eyebrow}
        </p>
        <h2 className="mt-2 max-w-2xl font-display text-[clamp(1.9rem,3.4vw,2.7rem)] font-medium leading-[1.06] tracking-[-0.035em] text-deep text-balance">
          {title}
        </h2>
        {description && (
          <p className="mt-3 max-w-xl text-[13px] leading-6 text-muted text-pretty">
            {description}
          </p>
        )}
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

export default function LandingPage() {
  const configured = isSupabaseConfigured();
  const primaryHref = configured ? "/login?mode=signup" : "/setup";
  return (
    <div className="min-h-dvh bg-canvas">
      <a
        href="#main-content"
        className="sr-only z-[60] rounded-xl bg-deep px-4 py-2.5 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-line/60 bg-canvas/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo href="/" />
          <nav className="hidden items-center gap-7 text-[12px] font-medium text-muted sm:flex">
            <a href="#how" className="transition-colors hover:text-deep">
              How it works
            </a>
            <a href="#fair" className="transition-colors hover:text-deep">
              Fair share
            </a>
            <a href="#kids" className="transition-colors hover:text-deep">
              Kids
            </a>
            <a href="#rules" className="transition-colors hover:text-deep">
              House rules
            </a>
          </nav>
          <div className="flex items-center gap-2">
            <ButtonLink href={configured ? "/login" : "/app"} variant="ghost" size="sm">
              {configured ? "Sign in" : "Live preview"}
            </ButtonLink>
            <ButtonLink href={primaryHref} size="sm" className="hidden sm:inline-flex">
              Start your house
            </ButtonLink>
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="relative overflow-hidden">
          <div
            className="pointer-events-none absolute -right-32 -top-24 h-[26rem] w-[26rem] rounded-full bg-mist blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -left-32 top-40 h-80 w-80 rounded-full bg-[#e9f0e8] blur-3xl"
            aria-hidden="true"
          />
          <div className="relative mx-auto grid max-w-6xl gap-12 px-4 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:pb-24">
            <div className="animate-rise">
              <Badge className="border border-[#d8e4e3] bg-white/70 text-teal">
                <Sparkles className="h-3 w-3" />
                The shared household list
              </Badge>
              <h1 className="mt-4 font-display text-[clamp(2.6rem,5.4vw,4.3rem)] font-medium leading-[0.98] tracking-[-0.045em] text-deep text-balance">
                The home you run{" "}
                <span className="relative whitespace-nowrap">
                  together
                  <svg
                    className="absolute -bottom-2 left-0 w-full text-seaglass"
                    viewBox="0 0 200 12"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M2 8.5c40-4 90-6 196-3"
                      stroke="currentColor"
                      strokeWidth="5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                , in one calm place.
              </h1>
              <p className="mt-6 max-w-md text-[14px] leading-7 text-muted text-pretty">
                Houseful puts the everyday work of a household in one shared
                place: who owns it, what it is worth, and how the work is
                really spread. Tasks, points, and a fairer share of the small
                things.
              </p>
              <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
                <ButtonLink href={primaryHref} size="lg">
                  {configured ? "Create your household" : "Connect Supabase"}
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink
                  href={configured ? "/login" : "/app"}
                  variant="secondary"
                  size="lg"
                >
                  {configured ? "Sign in" : "Take a look inside"}
                </ButtonLink>
              </div>
              <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-teal" />
                  Email, password or magic link
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-teal" />
                  Built for one shared house
                </span>
              </div>
            </div>

            <div className="animate-rise delay-1 relative">
              <div
                className="absolute -inset-4 -z-10 rounded-[36px] bg-gradient-to-br from-[#e7efee] via-[#f4f7f4] to-[#f6f0e3] blur-[1px]"
                aria-hidden="true"
              />
              <Card className="relative overflow-hidden p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
                      My day
                    </p>
                    <p className="mt-0.5 font-display text-xl font-medium text-deep">
                      Welcome home, Lil.
                    </p>
                  </div>
                  <AvatarStack members={paletteMembers} size="sm" />
                </div>

                <div className="mt-4 space-y-2">
                  {mockTasks.map((task) => (
                    <div
                      key={task.title}
                      className="flex items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-3"
                    >
                      <span className="flex h-8 w-8 items-center justify-center rounded-full border border-seaglass bg-wash text-teal">
                        <Check className="h-4 w-4" />
                      </span>
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#e7f0ef] text-base">
                        {task.emoji}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-deep">
                          {task.title}
                        </p>
                        <p className="text-[10px] text-muted">
                          {task.category} · {task.who} · {task.due}
                        </p>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#f6f0e3] px-2 py-1 text-[10px] font-semibold text-[#7c6744]">
                        <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                        {task.points}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-deep p-3.5 text-white">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-seaglass">
                      Your week
                    </p>
                    <p className="mt-1 font-display text-2xl font-medium">
                      45{" "}
                      <span className="font-sans text-[10px] text-white/80">
                        pts
                      </span>
                    </p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15">
                      <div className="h-full w-2/3 rounded-full bg-seaglass" />
                    </div>
                  </div>
                  <div className="rounded-2xl bg-wash p-3.5">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-muted">
                      Fair share
                    </p>
                    <p className="mt-1 font-display text-2xl font-medium text-deep">
                      82
                      <span className="font-sans text-[10px] text-muted">
                        /100
                      </span>
                    </p>
                    <p className="mt-1 text-[9px] text-muted">
                      work is spread well
                    </p>
                  </div>
                </div>
              </Card>

              <div className="animate-float absolute -bottom-5 -left-4 hidden rounded-2xl border border-line bg-paper px-3.5 py-2.5 shadow-lift sm:flex sm:items-center sm:gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f6f0e3]">
                  <Star className="h-3.5 w-3.5 fill-[#d3a35d] text-[#d3a35d]" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold text-deep">
                    Ada earned 20 stars
                  </p>
                  <p className="text-[9px] text-muted">for watering the plants</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="border-y border-line/70 bg-[#f1f5f4]">
          <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 sm:grid-cols-4 sm:px-6">
            {[
              { value: "One", label: "shared household, always in sync" },
              { value: "Any", label: "number of people per task" },
              { value: "Fair", label: "points credited to who did it" },
              { value: "Calm", label: "list view, no noise" },
            ].map((item) => (
              <div key={item.label}>
                <p className="font-display text-2xl font-medium tracking-[-0.03em] text-deep">
                  {item.value}
                </p>
                <p className="mt-1 text-[10.5px] leading-4 text-muted">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        <Section
          eyebrow="The whole house"
          title="A list everyone can actually see."
          description="Tasks live in one shared place. Assign them to one person or several. When someone finishes, their name and points go with it."
          className="px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="grid gap-4 md:grid-cols-3">
            {[
              {
                icon: <ListChecks className="h-5 w-5" />,
                title: "List view, no clutter",
                body: "Grouped by today, coming up, and anytime. Search, filter by person, and see what is unassigned.",
              },
              {
                icon: <Users className="h-5 w-5" />,
                title: "One or many owners",
                body: "A task can belong to several people. Open load is split evenly so shared work stays visible.",
              },
              {
                icon: <CheckCheck className="h-5 w-5" />,
                title: "Honest credit",
                body: "Points go to whoever marks it complete. Completion is attributed, not guessed.",
              },
            ].map((item) => (
              <Card key={item.title} className="p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-teal">
                  {item.icon}
                </span>
                <h3 className="mt-4 font-display text-xl font-medium tracking-[-0.02em] text-deep">
                  {item.title}
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-muted">
                  {item.body}
                </p>
              </Card>
            ))}
          </div>
        </Section>

        <Section
          eyebrow="Fair share"
          title="See how the work is spread, before it starts to feel uneven."
          description="A gentle read on who is carrying what this week: completed points, open load, and the categories where the work sits. Not a scoreboard to win — a conversation to have."
          className="px-4 pb-16 sm:px-6 sm:pb-24"
        >
          <div
            id="fair"
            className="grid scroll-mt-24 gap-4 lg:grid-cols-[1.2fr_0.8fr]"
          >
            <Card className="p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
                  Contribution this week
                </p>
                <Badge className="bg-[#f6f0e3] text-[#7c6744]">
                  <Sparkles className="h-3 w-3" />
                  Lil leading
                </Badge>
              </div>
              <div className="mt-5 space-y-5">
                {[
                  { name: "Lil", pts: 45, width: "90%", you: true },
                  { name: "Sam", pts: 30, width: "60%", you: false },
                  { name: "Ada", pts: 20, width: "40%", you: false },
                ].map((row) => (
                  <div key={row.name}>
                    <div className="flex items-baseline justify-between text-[12px]">
                      <span className="font-semibold text-deep">{row.name}</span>
                      <span className="text-[11px] text-muted">
                        {row.pts} pts
                      </span>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-mist">
                      <div
                        className={
                          row.you
                            ? "h-full rounded-full bg-deep"
                            : "h-full rounded-full bg-teal"
                        }
                        style={{ width: row.width }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-4">
              <Card className="border-0 bg-deep p-5 text-white">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-seaglass">
                    <Scale className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="font-display text-xl font-medium">
                      82 / 100
                    </p>
                    <p className="mt-1 text-[11px] leading-5 text-white/80">
                      A balance score built from completed points and current
                      open load across the adults in the house.
                    </p>
                  </div>
                </div>
              </Card>
              <Card className="p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-teal">
                  The last seven days
                </p>
                <div className="mt-4 flex h-24 items-end gap-1.5">
                  {[30, 55, 40, 70, 45, 90, 60].map((height, index) => (
                    <div
                      key={index}
                      className="flex-1 rounded-t-md bg-seaglass/70"
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
                <p className="mt-3 text-[10.5px] text-muted">
                  Small wins, made visible.
                </p>
              </Card>
            </div>
          </div>
        </Section>

        <Section
          eyebrow="Kids’ corner"
          title="Chores, but make them stars."
          description="Give kids their own playful screen with big chore cards, a star jar, and a weekly goal. Grown-ups can complete a chore on their behalf and the stars still go to the child."
          className="px-4 pb-16 sm:px-6 sm:pb-24"
        >
          <div
            id="kids"
            className="grid scroll-mt-24 gap-4 lg:grid-cols-[0.9fr_1.1fr]"
          >
            <Card className="relative overflow-hidden border-0 bg-deep p-6 text-white">
              <div
                className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-seaglass/25 blur-2xl"
                aria-hidden="true"
              />
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-seaglass">
                Ada’s corner
              </p>
              <p className="mt-2 font-display text-4xl font-medium leading-none tracking-[-0.04em]">
                120
                <span className="ml-1.5 text-sm font-sans text-white/80">
                  stars
                </span>
              </p>
              <div className="mt-5 rounded-2xl bg-white/10 p-4">
                <div className="flex items-center justify-between text-[10px] text-white/80">
                  <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em]">
                    <Star className="h-3.5 w-3.5 fill-[#f0d29a] text-[#f0d29a]" />
                    This week
                  </span>
                  <span>42 / 60 stars</span>
                </div>
                <div className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/15">
                  <div className="h-full w-[70%] rounded-full bg-[#f0d29a]" />
                </div>
                <p className="mt-2 text-[10.5px] text-white/80">
                  18 more stars to fill the jar.
                </p>
              </div>
            </Card>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { title: "Water the plants", emoji: "🌿", pts: 5 },
                { title: "Tidy the shoes", emoji: "👟", pts: 10 },
                { title: "Set the table", emoji: "🍽️", pts: 10 },
                { title: "Feed the cat", emoji: "🐾", pts: 5 },
              ].map((chore) => (
                <Card key={chore.title} className="p-4">
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e7f0ef] text-2xl">
                    {chore.emoji}
                  </span>
                  <p className="mt-3 text-[13px] font-semibold text-deep">
                    {chore.title}
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f6f0e3] px-2.5 py-1 text-[10.5px] font-semibold text-[#7c6744]">
                      <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
                      {chore.pts} stars
                    </span>
                    <span className="text-[11px] font-semibold text-teal">
                      I did it!
                    </span>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </Section>

        <Section
          eyebrow="House rules"
          title="You decide who can do what."
          description="Admins control the household policy: who can add tasks, who can edit them, and who can mark them complete. Keep it open, or tighten it when the house needs more structure."
          className="px-4 pb-16 sm:px-6 sm:pb-24"
        >
          <div
            id="rules"
            className="grid scroll-mt-24 gap-4 sm:grid-cols-3"
          >
            {[
              {
                title: "Add tasks",
                value: "Everyone",
                body: "Anyone at home can put something on the list.",
              },
              {
                title: "Edit tasks",
                value: "Everyone",
                body: "Change details together. Admins can lock this down.",
              },
              {
                title: "Complete tasks",
                value: "Assignees",
                body: "The people who own it get the credit.",
              },
            ].map((rule) => (
              <Card key={rule.title} className="p-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                  {rule.title}
                </p>
                <p className="mt-1.5 font-display text-2xl font-medium tracking-[-0.02em] text-deep">
                  {rule.value}
                </p>
                <p className="mt-1.5 text-[11.5px] leading-5 text-muted">
                  {rule.body}
                </p>
              </Card>
            ))}
          </div>
        </Section>

        <Section
          eyebrow="How it works"
          title="Set the house up in a few calm steps."
          className="px-4 pb-16 sm:px-6 sm:pb-24"
        >
          <div id="how" className="grid scroll-mt-24 gap-4 md:grid-cols-3">
            {[
              {
                step: "01",
                icon: <House className="h-5 w-5" />,
                title: "Make your household",
                body: "Create the shared space and invite the people you live with using a simple code.",
              },
              {
                step: "02",
                icon: <ListChecks className="h-5 w-5" />,
                title: "Put the work in the open",
                body: "Add tasks, give them points, and assign one or many people. Set the rules together.",
              },
              {
                step: "03",
                icon: <Heart className="h-5 w-5" />,
                title: "Share the load",
                body: "Tick off what you do, watch the fairness insight, and rebalance before it gets heavy.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="relative rounded-[24px] border border-line bg-paper p-5 shadow-soft"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-teal">
                    {item.icon}
                  </span>
                  <span className="font-display text-2xl text-seaglass">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-4 font-display text-xl font-medium tracking-[-0.02em] text-deep">
                  {item.title}
                </h3>
                <p className="mt-2 text-[12px] leading-6 text-muted">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </Section>

        <section className="px-4 pb-16 sm:px-6 sm:pb-24">
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[32px] bg-deep px-6 py-12 text-center text-white sm:px-10 sm:py-16">
            <div
              className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-seaglass/20 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-teal/30 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative mx-auto max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-seaglass">
                <Sparkles className="h-3 w-3" />
                A calmer house starts here
              </span>
              <h2 className="mt-4 font-display text-[clamp(2rem,4vw,3rem)] font-medium leading-[1.04] tracking-[-0.04em] text-balance">
                Put the everyday work on the table.
              </h2>
              <p className="mt-3 text-[13px] leading-6 text-white/80">
                One shared household, every task in the open, and a fairer split
                of the small things that keep home running.
              </p>
              <div className="mt-6 flex flex-col items-center justify-center gap-2.5 sm:flex-row">
                <ButtonLink
                  href={primaryHref}
                  size="lg"
                  className="bg-paper text-deep hover:bg-white hover:text-ink"
                >
                  {configured ? "Start your household" : "Connect Supabase"}
                  <ArrowRight className="h-4 w-4" />
                </ButtonLink>
                <ButtonLink
                  href="/login"
                  size="lg"
                  className="border border-white/20 bg-white/5 text-white hover:bg-white/10"
                >
                  Sign in
                </ButtonLink>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line/70 bg-[#f1f5f4]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href="/" compact />
            <div>
              <p className="text-[12px] font-semibold text-deep">houseful</p>
              <p className="text-[10px] text-muted">
                the home you run together
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-[11px] text-muted">
            <Link href="/login" className="transition-colors hover:text-deep">
              Sign in
            </Link>
            <Link href="/setup" className="transition-colors hover:text-deep">
              Setup
            </Link>
            <a href="#how" className="transition-colors hover:text-deep">
              How it works
            </a>
            <span className="text-muted">
              © {new Date().getFullYear()} Houseful
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
