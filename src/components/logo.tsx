import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The house mark is two nested line-drawn houses: the home, and the home
 * inside it. The brand blue-green stays fixed in both themes so the logo
 * reads the same everywhere, while the wordmark follows the theme tokens.
 */
export function HousefulMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex h-9 w-9 items-center justify-center overflow-hidden rounded-[13px]",
        className,
      )}
      style={{ backgroundColor: "#628B8D" }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 40" className="h-7 w-7" fill="none">
        {/* Outer house: straight side walls and roof, left open at the base. */}
        <path
          d="M6 33.5V18.1L20 6.5l14 11.6v15.4"
          stroke="#FAFBFA"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* The home inside: the same open shape, drawn a little smaller. */}
        <path
          d="M11 30.5V19.5L20 12.1l9 7.4v11"
          stroke="#EAF0F0"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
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
      className={cn("inline-flex min-h-11 items-center gap-2.5 sm:min-h-0", className)}
      aria-label="Houseful home"
    >
      <HousefulMark />
      {!compact && (
        <span
          className={cn(
            "font-display text-[23px] font-semibold leading-none tracking-[-0.045em]",
            inverted ? "text-white" : "text-deep",
          )}
        >
          houseful<span className="text-teal">.</span>
        </span>
      )}
    </Link>
  );
}
