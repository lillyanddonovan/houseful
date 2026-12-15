import { after } from "next/server";
import {
  recordEvent,
  type EventName,
  type EventProperties,
  type EventScope,
} from "@/lib/analytics";

/**
 * Queue a product event after the response is sent so analytics never adds
 * latency to a household action. Falls back to a direct write outside a
 * request scope (for example in a script).
 */
export function recordEventAfter(
  scope: EventScope,
  name: EventName,
  properties: EventProperties = {},
): void {
  try {
    after(() => recordEvent(scope, name, properties));
  } catch {
    void recordEvent(scope, name, properties);
  }
}
