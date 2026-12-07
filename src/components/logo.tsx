import Link from "next/link";
import { cn } from "@/lib/utils";

export function HousefulMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-[13px]",
        inverted ? "bg-paper text-deep" : "bg-deep text-paper",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 32 32" className="h-[21px] w-[21px]" fill="none">
        <path
          d="M5.5 15.1 16 6.2l10.5 8.9v9.4a2.1 2.1 0 0 1-2.1 2.1H18v-7.2h-4v7.2H7.6a2.1 2.1 0 0 1-2.1-2.1v-9.4Z"
          fill="currentColor"
        />
        <path
          d="M22.9 8.1v5.7"
          stroke={inverted ? "#304B50" : "#FAFBFA"}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="22.9" cy="6.5" r="1.7" fill="#B9D0D0" />
      </svg>
    </span>
  );
}

export function Logo({
  href = "/",
  className,
  inverted = false,
  compact = false,
}: {
  href?: string;
  className?: string;
  inverted?: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5", className)}
      aria-label="Houseful home"
    >
      <HousefulMark inverted={inverted} />
      {!compact && (
        <span
          className={cn(
            "font-display text-[23px] font-semibold leading-none tracking-[-0.045em]",
            inverted ? "text-paper" : "text-deep",
          )}
        >
          houseful<span className="text-teal">.</span>
        </span>
      )}
    </Link>
  );
}
