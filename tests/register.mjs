// Register the "@/..." path alias resolver so the core-math tests can import
// the real app source with Node's built-in TypeScript support.
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = new URL(specifier.slice(2), root);
      const candidates = [
        base,
        new URL(`${base.href}.ts`),
        new URL(`${base.href}.tsx`),
        new URL(`${base.href}/index.ts`),
      ];
      for (const candidate of candidates) {
        if (existsSync(fileURLToPath(candidate))) {
          return { url: candidate.href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
