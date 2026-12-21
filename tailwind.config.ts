import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: "#0B0F14",
        "ink-soft": "#313A46",
        "ink-mute": "#667085",
        paper: "#FFFFFF",
        "paper-dim": "#F5F6F8",
        "paper-deep": "#ECEEF2",
        line: "#E4E7EC",
        "line-strong": "#D0D5DD",
        accent: "#6C5CE7",
        "accent-deep": "#5346C7",
        // Legacy Neo-Brutalist names, remapped to the soft app palette so every
        // existing surface picks up the new look without touching its markup.
        yellow: "#EEEBFF",
        "yellow-deep": "#DCD5FF",
        blue: "#E9F1FF",
        "blue-deep": "#CFE0FF",
        coral: "#FFEDEA",
        "coral-deep": "#FFD9D2",
        green: "#E8F7EE",
        "green-deep": "#CDEBD9",
      },
      fontFamily: {
        display: [
          "Plus Jakarta Sans Variable",
          "Plus Jakarta Sans",
          "system-ui",
          "sans-serif",
        ],
        sans: [
          "Plus Jakarta Sans Variable",
          "Plus Jakarta Sans",
          "system-ui",
          "sans-serif",
        ],
        mono: [
          "Plus Jakarta Sans Variable",
          "Plus Jakarta Sans",
          "ui-monospace",
          "sans-serif",
        ],
      },
      fontSize: {
        "display-xl": ["clamp(2.6rem, 6.4vw, 4.6rem)", { lineHeight: "1.04", letterSpacing: "-0.03em", fontWeight: "800" }],
        "display-lg": ["clamp(2.2rem, 5vw, 3.6rem)", { lineHeight: "1.06", letterSpacing: "-0.028em", fontWeight: "800" }],
        "display-md": ["clamp(1.7rem, 3.2vw, 2.5rem)", { lineHeight: "1.12", letterSpacing: "-0.022em", fontWeight: "800" }],
        "display-sm": ["clamp(1.25rem, 2.2vw, 1.75rem)", { lineHeight: "1.2", letterSpacing: "-0.018em", fontWeight: "700" }],
      },
      boxShadow: {
        punch: "0 1px 2px rgba(16,24,40,0.05)",
        hard: "0 18px 40px -20px rgba(16,24,40,0.28), 0 2px 6px rgba(16,24,40,0.05)",
        "hard-sm": "0 6px 16px -10px rgba(16,24,40,0.22), 0 1px 2px rgba(16,24,40,0.05)",
        "hard-lg": "0 28px 60px -28px rgba(16,24,40,0.32), 0 3px 8px rgba(16,24,40,0.05)",
        "hard-xl": "0 36px 80px -34px rgba(16,24,40,0.36)",
        "hard-blue": "0 18px 40px -22px rgba(16,24,40,0.22)",
        "hard-coral": "0 18px 40px -22px rgba(16,24,40,0.22)",
        "hard-green": "0 18px 40px -22px rgba(16,24,40,0.22)",
        "hard-yellow": "0 18px 40px -22px rgba(16,24,40,0.22)",
        inset: "inset 0 0 0 1px #E4E7EC",
        card: "0 1px 2px rgba(16,24,40,0.04), 0 12px 28px -18px rgba(16,24,40,0.25)",
        lift: "0 24px 50px -24px rgba(16,24,40,0.3), 0 2px 6px rgba(16,24,40,0.05)",
      },
      borderRadius: {
        xl: "0.875rem",
        "2xl": "1.125rem",
        "3xl": "1.5rem",
      },
      borderWidth: {
        thick: "1px",
      },
      maxWidth: {
        shell: "1440px",
        prose: "68ch",
      },
      transitionTimingFunction: {
        snap: "cubic-bezier(0.2, 0.9, 0.2, 1)",
      },
      keyframes: {
        marquee: {
          "0%": { transform: "translate3d(0,0,0)" },
          "100%": { transform: "translate3d(-50%,0,0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-160% 0" },
          "100%": { backgroundPosition: "260% 0" },
        },
        bob: {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        blink: {
          "0%, 49%": { opacity: "1" },
          "50%, 100%": { opacity: "0.25" },
        },
      },
      animation: {
        marquee: "marquee 42s linear infinite",
        "marquee-fast": "marquee 24s linear infinite",
        shimmer: "shimmer 1.6s ease-in-out infinite",
        bob: "bob 6s ease-in-out infinite",
        blink: "blink 1.4s steps(1) infinite",
      },
    },
  },
  plugins: [],
};

export default config;
