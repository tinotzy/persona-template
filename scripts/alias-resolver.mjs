/**
 * alias-resolver.mjs — teach plain Node the `@/…` import alias.
 *
 * The app resolves `@/lib/x` through tsconfig, but the check scripts run on bare
 * Node (`--experimental-strip-types`), which only understands real paths. Rather
 * than forcing every module to use brittle `../../lib/x.ts` specifiers, this hook
 * maps `@/` onto the repository root and tries the TypeScript extensions Node
 * does not guess. Nothing else about resolution changes.
 */

const ROOT = new URL("../", import.meta.url);

export async function resolve(specifier, context, next) {
  if (!specifier.startsWith("@/")) return next(specifier, context);

  const base = new URL(specifier.slice(2), ROOT);
  const candidates = [
    base.href,
    `${base.href}.ts`,
    `${base.href}.tsx`,
    `${base.href}/index.ts`,
  ];

  for (const candidate of candidates) {
    try {
      return await next(candidate, context);
    } catch {
      // Try the next extension; the alias may point at a directory or a .tsx file.
    }
  }

  throw new Error(`cannot resolve ${specifier} from ${context.parentURL ?? "the app"}`);
}
