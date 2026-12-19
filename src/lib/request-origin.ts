function bareHost(host: string) {
  const trimmed = host.trim().toLowerCase();
  if (trimmed.startsWith("[")) return trimmed;
  return trimmed.split(":")[0] ?? "";
}

export function isLocalNetworkHost(host: string) {
  const name = bareHost(host);
  return (
    name === "localhost" ||
    name === "[::1]" ||
    name.endsWith(".local") ||
    name.startsWith("127.") ||
    name.startsWith("10.") ||
    name.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(name)
  );
}

/**
 * Behind a proxy (Vercel, Cloudflare, etc.) prefer the forwarded headers. On a
 * direct HTTP development request — including an iPad hitting the laptop over
 * its LAN IP — fall back to the actual protocol/host instead of assuming HTTPS.
 */
export function requestOriginFrom(
  hostHeader: string | null | undefined,
  protoHeader: string | null | undefined,
  fallbackProtocol = "http",
) {
  const host = hostHeader?.split(",")[0]?.trim() || "";
  if (!host) return "";
  const forwardedProto = protoHeader?.split(",")[0]?.trim();
  const protocol =
    forwardedProto || (isLocalNetworkHost(host) ? "http" : fallbackProtocol);
  return `${protocol}://${host}`;
}
