import { cn } from "@/lib/utils";

/**
 * Renders an emoji with a CSS-controlled fallback. "Reduce emojis" hides the
 * emoji spans and reveals the fallback (usually initials or a first letter)
 * without changing the markup or meaning for screen readers.
 */
export function AppEmoji({
  emoji,
  fallback,
  className,
}: {
  emoji?: string | null;
  fallback?: string;
  className?: string;
}) {
  if (!emoji) {
    return fallback ? <span className={className}>{fallback}</span> : null;
  }
  return (
    <>
      <span className={cn("app-emoji", className)} aria-hidden="true">
        {emoji}
      </span>
      {fallback ? (
        <span
          className={cn("app-emoji-fallback", className)}
          aria-hidden="true"
        >
          {fallback}
        </span>
      ) : null}
    </>
  );
}
