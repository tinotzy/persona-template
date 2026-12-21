/** Registers the `@/` resolver for the check scripts. See alias-resolver.mjs. */
import { register } from "node:module";

register(new URL("./alias-resolver.mjs", import.meta.url));
