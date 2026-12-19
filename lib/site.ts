/**
 * Brand + deployment configuration for Persona Template.
 * Every user-facing string that identifies the product lives here.
 */

export const SITE = {
  name: "Persona Template",
  brand: "PERSONA TEMPLATE",
  shortBrand: "Persona",
  developer: "TinoXD",
  developerLabel: "Developed by TinoXD",
  repo: "https://github.com/tinotzy/persona-template",
  upstream: (process.env.PERSONA_UPSTREAM || "https://templateviral.web.id").replace(/\/+$/, ""),
  tagline: "CapCut templates and Alight Motion presets, indexed for people who actually edit.",
  description:
    "Persona Template is a curated index of CapCut templates and Alight Motion presets. Browse by app, aspect ratio, photo slots and duration, then preview before you commit.",
  keywords: [
    "Persona Template",
    "CapCut template",
    "Alight Motion preset",
    "template CapCut viral",
    "preset Alight Motion",
    "TinoXD",
  ],
  locale: "en_US",
  lang: "en",
} as const;

export const NAV = [
  { href: "/", label: "Home" },
  { href: "/capcut", label: "CapCut" },
  { href: "/alight-motion", label: "Alight Motion" },
  { href: "/explore", label: "Explore" },
  { href: "/from-link", label: "From link" },
] as const;

export const APP_META = {
  capcut: {
    id: "capcut",
    name: "CapCut",
    label: "CapCut Template",
    short: "CAPCUT",
    accent: "blue",
    href: "/capcut",
    blurb:
      "Templates built for CapCut. Drop in your photos, keep the transitions, export straight to your timeline.",
  },
  "alight-motion": {
    id: "alight-motion",
    name: "Alight Motion",
    label: "Alight Motion Preset",
    short: "ALIGHT MOTION",
    accent: "coral",
    href: "/alight-motion",
    blurb:
      "Alight Motion presets with full motion control. Load the project, swap the media, tune the keyframes.",
  },
} as const;

export type AppSlug = keyof typeof APP_META;

/** Absolute origin used for canonical URLs, Open Graph images and sitemap. */
export function siteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  if (vercel) return `https://${vercel.replace(/\/+$/, "")}`;
  return "http://localhost:3000";
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}
