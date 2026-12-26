export const REDUCE_EMOJI_COOKIE_KEY = "houseful_reduce_emoji";

/** Device-local preference for hiding decorative emojis and showing initials. */
export function isReducedEmoji(value: string | null | undefined) {
  return value === "on";
}
