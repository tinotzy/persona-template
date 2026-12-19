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
        ink: "#151515",
        "ink-soft": "#2B2B2B",
        "ink-mute": "#57534E",
        paper: "#F5F0E6",
        "paper-dim": "#EBE4D6",
        "paper-deep": "#DDD4C2",
        yellow: "#FFD928",
        "yellow-deep": "#F2C400",
        blue: "#9CCBFF",
        "blue-deep": "#6FB0F5",
        coral: "#FF8D7A",
        "coral-deep": "#F5725C",
        green: "#B7E29B",
        "green-deep": "#93CE6F",
      },
      fontFamily: {
        display: ["Archivo Black", "Impact", "system-ui", "sans-serif"],
        sans: ["Space Grotesk Variable", "Space Grotesk", "system-ui", "sans-serif"],
        mono: ["Space Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "display-xl": ["clamp(3rem, 9.2vw, 8rem)", { lineHeight: "0.84", letterSpacing: "-0.035em" }],
        "display-lg": ["clamp(2.6rem, 7vw, 5.5rem)", { lineHeight: "0.88", letterSpacing: "-0.03em" }],
        "display-md": ["clamp(2rem, 4.4vw, 3.4rem)", { lineHeight: "0.94", letterSpacing: "-0.02em" }],
        "display-sm": ["clamp(1.5rem, 2.6vw, 2.15rem)", { lineHeight: "1", letterSpacing: "-0.015em" }],
      },
      boxShadow: {
        punch: "3px 3px 0 0 #151515",
        hard: "6px 6px 0 0 #151515",
        "hard-sm": "4px 4px 0 0 #151515",
        "hard-lg": "10px 10px 0 0 #151515",
        "hard-xl": "14px 14px 0 0 #151515",
        "hard-blue": "6px 6px 0 0 #9CCBFF",
        "hard-coral": "6px 6px 0 0 #FF8D7A",
        "hard-green": "6px 6px 0 0 #B7E29B",
        "hard-yellow": "6px 6px 0 0 #FFD928",
        inset: "inset 0 0 0 3px #151515",
      },
      borderWidth: {
        thick: "3px",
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
