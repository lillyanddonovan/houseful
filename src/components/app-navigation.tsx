"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ChartColumn,
  House,
  LogOut,
  Settings2,
  Sparkles,
  Users,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { Avatar } from "@/components/ui";
import { signOutAction } from "@/app/actions/household";
import { cn, firstName } from "@/lib/utils";
import type { HouseholdMember } from "@/lib/types";

const baseNavItems = [
  {
    href: "/app",
    label: "Areas",
    shortLabel: "Areas",
    icon: House,
    exact: true,
  },
  {
    href: "/app/calendar",
    label: "Calendar",
    shortLabel: "Calendar",
    icon: CalendarDays,
  },
  {
    href: "/app/feed",
    label: "Feed",
    shortLabel: "Feed",
    icon: Users,
  },
  {
    href: "/app/kids",
    label: "Kids' corner",
    shortLabel: "Kids",
    icon: Sparkles,
    kidsOnly: true,
  },
  {
    href: "/app/insights",
    label: "Insights",
    shortLabel: "Insights",
    icon: ChartColumn,
  },
  {
    href: "/app/settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: Settings2,
  },
];

function isActive(pathname: string, href: string, exact?: boolean) {
  if (href === "/app" && pathname.startsWith("/app/areas")) return true;
  return exact ? pathname === href : pathname.startsWith(href);
}

export function AppNavigation({
  householdName,
  member,
  memberCount,
  showKids,
}: {
  householdName: string;
  member: HouseholdMember;
  memberCount: number;
  showKids: boolean;
}) {
  const pathname = usePathname();
  const navItems = baseNavItems.filter(
    (item) => !item.kidsOnly || showKids,
  );
  const mobileColumns =
    navItems.length >= 7
      ? "grid-cols-7"
      : navItems.length === 6
        ? "grid-cols-6"
        : "grid-cols-5";

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line/70 bg-[#f1f5f4] px-4 py-5 lg:flex">
        <div className="px-2">
          <Logo href="/app" />
        </div>

        <div className="mt-8 rounded-2xl border border-white/80 bg-white/55 p-3.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted">
            Your household
          </p>
          <p className="mt-1 truncate font-display text-[19px] font-medium tracking-[-0.02em] text-deep">
            {householdName}
          </p>
          <p className="mt-0.5 text-[11px] text-muted">
            {memberCount} {memberCount === 1 ? "person" : "people"} keeping
            things moving
          </p>
        </div>

        <nav className="mt-7 space-y-1.5" aria-label="Main navigation">
          {navItems.map((item) => {
            const active = isActive(pathname, item.href, item.exact);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] font-medium transition-all",
                  active
                    ? "bg-deep text-white shadow-[0_12px_30px_-18px_rgba(48,75,80,0.8)]"
                    : "text-muted hover:bg-white/80 hover:text-deep",
                )}
              >
                <span
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-xl transition-colors",
                    active
                      ? "bg-white/12 text-seaglass"
                      : "bg-white/50 text-teal group-hover:bg-white",
                  )}
                >
                  <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                </span>
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto">
          <div className="mb-3 rounded-2xl bg-seaglass/35 px-4 py-3.5">
            <p className="text-[11px] font-semibold text-deep">
              Small things, shared.
            </p>
            <p className="mt-1 text-[11px] leading-4 text-muted">
              A fair share begins with everyone seeing the work.
            </p>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/55 p-2.5">
            <Avatar member={member} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-deep">
                {member.display_name}
              </p>
              <p className="text-[10px] capitalize text-muted">{member.role}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-deep"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line/70 bg-canvas/85 px-4 backdrop-blur-xl lg:hidden">
        <Logo href="/app" />
        <div className="flex items-center gap-2.5">
          <span className="max-w-32 truncate rounded-full bg-mist px-3 py-1.5 text-[11px] font-medium text-muted">
            {householdName}
          </span>
          <Avatar member={member} size="sm" />
        </div>
      </header>

      <nav
        className={cn(
          "fixed inset-x-3 bottom-3 z-40 grid rounded-[22px] border border-white/70 bg-paper/95 p-1.5 shadow-lift backdrop-blur-xl lg:hidden",
          mobileColumns,
        )}
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center gap-1 rounded-2xl py-2 text-[9px] font-semibold transition-all",
                active
                  ? "bg-deep text-white"
                  : "text-muted hover:bg-mist hover:text-deep",
              )}
            >
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              <span className="truncate">{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function MobileGreeting({
  name,
  date,
}: {
  name: string;
  date: string;
}) {
  return (
    <div className="lg:hidden">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-teal">
        {date}
      </p>
      <p className="mt-1 font-display text-2xl font-medium text-deep">
        Hey, {firstName(name)}.
      </p>
    </div>
  );
}
