import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowRight, Sparkles, Star } from "lucide-react";
import { AppEmoji } from "@/components/app-emoji";
import { cn } from "@/lib/utils";
import { getInitials } from "@/lib/utils";
import type { HouseholdMember } from "@/lib/types";

type Variant = "primary" | "secondary" | "soft" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "icon";

const variants: Record<Variant, string> = {
  primary:
    "bg-deep text-white shadow-[0_10px_28px_-16px_rgba(48,75,80,0.75)] hover:bg-ink active:translate-y-px",
  secondary:
    "border border-line bg-paper text-deep shadow-soft hover:border-seaglass hover:bg-wash active:translate-y-px",
  soft: "bg-mist text-deep hover:bg-seaglass/60 active:translate-y-px",
  ghost: "text-muted hover:bg-mist hover:text-deep",
  danger: "bg-[#f5eae6] text-[#8e4a37] hover:bg-[#efdcd5]",
  accent: "bg-teal text-white shadow-soft hover:bg-[#557d7f] active:translate-y-px",
};

const sizes: Record<Size, string> = {
  // Small controls still meet the 44px touch target on phones and tighten
  // to their compact desktop height from 640px up.
  sm: "h-11 rounded-xl px-3.5 text-[13px] gap-1.5 sm:h-9 sm:px-3",
  md: "h-11 rounded-2xl px-4 text-sm gap-2",
  lg: "h-13 rounded-2xl px-6 text-[15px] gap-2.5",
  icon: "h-11 w-11 rounded-xl sm:h-10 sm:w-10",
};

export function buttonClass({
  variant = "primary",
  size = "md",
  className,
}: {
  variant?: Variant;
  size?: Size;
  className?: string;
} = {}) {
  return cn(
    "inline-flex items-center justify-center font-medium transition-all disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    className,
  );
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
}) {
  return (
    <button
      className={buttonClass({ variant, size, className })}
      {...props}
    />
  );
}

export function ButtonLink({
  href,
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className={buttonClass({ variant, size, className })}
      {...props}
    >
      {children}
    </Link>
  );
}

export function Card({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-card border border-line bg-paper shadow-soft",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Badge({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-caption font-medium leading-none tracking-wide",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function PointsPill({
  points,
  className,
  label = "pts",
}: {
  points: number;
  className?: string;
  label?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-[#f6f0e3] px-2.5 py-1 text-[11px] font-semibold text-[#7c6744]",
        className,
      )}
    >
      <Star className="h-3 w-3 fill-[#d3a35d] text-[#d3a35d]" />
      {points}
      <span className="font-medium opacity-70">{label}</span>
    </span>
  );
}

export function Avatar({
  member,
  size = "md",
  className,
  ring = false,
}: {
  member: Pick<HouseholdMember, "display_name" | "emoji" | "color" | "role">;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  ring?: boolean;
}) {
  const dimension = {
    xs: "h-6 w-6 text-[11px]",
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-12 w-12 text-base",
    xl: "h-16 w-16 text-xl",
  }[size];

  return (
    <span
      title={member.display_name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full border bg-paper font-semibold",
        ring && "ring-2 ring-paper",
        dimension,
        className,
      )}
      style={{
        backgroundColor: `${member.color}22`,
        borderColor: `${member.color}55`,
        color: member.color,
      }}
    >
      {member.emoji ? (
        <AppEmoji
          emoji={member.emoji}
          fallback={getInitials(member.display_name)}
        />
      ) : (
        getInitials(member.display_name)
      )}
    </span>
  );
}

export function AvatarStack({
  members,
  size = "sm",
  max = 4,
  className,
}: {
  members: HouseholdMember[];
  size?: "xs" | "sm" | "md";
  max?: number;
  className?: string;
}) {
  const visible = members.slice(0, max);
  const overflow = members.length - visible.length;

  return (
    <div className={cn("flex items-center -space-x-1.5", className)}>
      {visible.map((member) => (
        <Avatar key={member.id} member={member} size={size} ring />
      ))}
      {overflow > 0 && (
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-line bg-mist text-[10px] font-semibold text-muted ring-2 ring-paper">
          +{overflow}
        </span>
      )}
    </div>
  );
}

export function ProgressBar({
  value,
  className,
  barClassName,
  label = "Progress",
}: {
  value: number;
  className?: string;
  barClassName?: string;
  label?: string;
}) {
  return (
    <div
      className={cn("h-2 overflow-hidden rounded-full bg-mist", className)}
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn(
          "h-full rounded-full bg-teal transition-all duration-700",
          barClassName,
        )}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

const ATTENTION_TONES = [
  { min: 85, bar: "bg-[#b85a4a]", text: "text-[#9c4537]", label: "Time to Get It Done" },
  { min: 65, bar: "bg-[#d97845]", text: "text-[#a6532a]", label: "A Little Behind" },
  { min: 40, bar: "bg-[#d3a35d]", text: "text-[#7e5c2c]", label: "Worth a Look" },
  { min: 20, bar: "bg-[#7fb08a]", text: "text-[#4f7a60]", label: "Coming Up" },
  { min: 0,  bar: "bg-[#5cc7a3]", text: "text-[#2f7a61]", label: "Looking Good" },
] as const;

export function attentionTone(score: number) {
  return ATTENTION_TONES.find((tone) => score >= tone.min) ?? ATTENTION_TONES[4];
}

export function AttentionBar({
  score,
  className,
  showValue = false,
  label = "How due this is",
}: {
  score: number;
  className?: string;
  showValue?: boolean;
  label?: string;
}) {
  const tone = attentionTone(score);
  const clamped = Math.max(0, Math.min(100, score));
  const fillWidth = Math.max(8, clamped);
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <div
        className="h-2 flex-1 overflow-hidden rounded-full bg-mist"
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        title={`Due progress: ${Math.round(clamped)}%`}
      >
        <div
          className={cn("h-full rounded-full transition-all duration-700", tone.bar)}
          style={{ width: `${fillWidth}%` }}
        />
      </div>
      {showValue && (
        <span className={cn("shrink-0 text-[10.5px] font-semibold", tone.text)}>
          {Math.round(clamped)}
        </span>
      )}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-5 pb-7 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="mb-2 text-caption font-semibold uppercase tracking-[0.2em] text-teal">
            {eyebrow}
          </p>
        )}
        <h1 className="font-display text-[clamp(2.05rem,4vw,3.15rem)] font-medium leading-[1.02] tracking-[-0.035em] text-deep text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted text-pretty">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-card border border-dashed border-seaglass bg-wash/60 px-6 py-14 text-center",
        className,
      )}
    >
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-teal shadow-soft">
        {icon ?? <Sparkles className="h-6 w-6" />}
      </span>
      <h3 className="font-display text-xl font-medium text-deep">{title}</h3>
      <p className="mt-2 max-w-sm text-sm leading-6 text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SectionTitle({
  children,
  action,
  className,
}: {
  children: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-4", className)}>
      <h2 className="text-[12px] font-semibold uppercase tracking-[0.16em] text-muted">
        {children}
      </h2>
      {action}
    </div>
  );
}

export function ArrowLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal transition-colors hover:text-deep"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5" />
    </Link>
  );
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
  className,
}: {
  label: string;
  hint?: string;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-[12px] font-semibold uppercase tracking-[0.12em] text-muted"
        >
          {label}
        </label>
        {hint && <span className="text-[11px] text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export const inputClass =
  "h-11 w-full rounded-control border border-line bg-paper px-3.5 text-sm text-deep placeholder:text-muted transition-colors hover:border-seaglass focus:border-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

export const textareaClass =
  "min-h-24 w-full resize-y rounded-control border border-line bg-paper px-3.5 py-3 text-sm leading-6 text-deep placeholder:text-muted transition-colors hover:border-seaglass focus:border-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper";

export const selectClass =
  "h-11 w-full appearance-none rounded-control border border-line bg-paper px-3.5 text-sm text-deep transition-colors hover:border-seaglass focus:border-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal focus-visible:ring-offset-2 focus-visible:ring-offset-paper";
