/** Keeps redirect destinations inside the app after login/form actions. */
export function safeReturnTo(
  value: FormDataEntryValue | string | null | undefined,
  fallback = "/app",
) {
  const raw = typeof value === "string" ? value : fallback;
  return raw.startsWith("/app") && !raw.startsWith("//") ? raw : fallback;
}

export function withQuery(
  path: string,
  params: Record<string, string | null | undefined>,
) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== undefined && value !== "") {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}
