"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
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
    label: "Home",
    shortLabel: "Home",
    icon: House,
    exact: true,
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
    desktopOnly: true,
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
  // Bottom navigation stays at five destinations or fewer. Settings lives on
  // the profile chip in the mobile header and in the desktop sidebar.
  const mobileItems = navItems.filter((item) => !("desktopOnly" in item));
  const mobileColumns = {
    5: "grid-cols-5",
    4: "grid-cols-4",
    3: "grid-cols-3",
  }[mobileItems.length] ?? "grid-cols-5";

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-[264px] shrink-0 flex-col border-r border-line/70 bg-[#f1f5f4] px-4 py-5 lg:flex">
        <div className="px-2">
          <Logo href="/app" />
          <div className="mt-4 border-t border-line/60 pt-3.5">
            <div className="flex items-start gap-2.5">
              <span
                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p
                  className="line-clamp-2 font-display text-[18px] font-medium leading-snug tracking-[-0.025em] text-deep [overflow-wrap:anywhere]"
                  title={householdName}
                >
                  {householdName}
                </p>
                <p className="mt-0.5 text-[10.5px] leading-4 text-muted">
                  {memberCount} {memberCount === 1 ? "person" : "people"}{" "}
                  keeping things moving
                </p>
              </div>
            </div>
          </div>
        </div>

        <nav className="mt-6 space-y-1.5" aria-label="Main navigation">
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
                  <Icon
                    className="h-[17px] w-[17px]"
                    strokeWidth={1.8}
                    aria-hidden="true"
                  />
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
              <p className="text-[11px] capitalize text-muted">{member.role}</p>
            </div>
            <form action={signOutAction}>
              <button
                type="submit"
                className="tap-target flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-mist hover:text-deep"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between border-b border-line/70 bg-canvas/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
        <Logo href="/app" />
        <Link
          href="/app/settings"
          className="flex min-h-11 items-center gap-2.5 rounded-2xl pr-1 transition-colors hover:bg-mist/70"
        >
          <span className="max-w-32 truncate rounded-full bg-mist px-3 py-1.5 text-[11px] font-medium text-muted">
            {householdName}
          </span>
          <span aria-hidden="true">
            <Avatar member={member} size="sm" />
          </span>
          <span className="sr-only">Settings</span>
        </Link>
      </header>

      <nav
        className={cn(
          "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 grid rounded-[22px] border border-white/70 bg-paper/95 p-1.5 shadow-lift backdrop-blur-xl lg:hidden",
          mobileColumns,
        )}
        aria-label="Mobile navigation"
      >
        {mobileItems.map((item) => {
          const active = isActive(pathname, item.href, item.exact);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[11px] font-semibold transition-all",
                active
                  ? "bg-deep text-white"
                  : "text-muted hover:bg-mist hover:text-deep",
              )}
            >
              <Icon
                className="h-5 w-5"
                strokeWidth={1.8}
                aria-hidden="true"
              />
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
