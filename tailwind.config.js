/** @type {import('tailwindcss').Config} */
// DRAGONFLY-STYLE DEMO THEME
// Palette + easings lifted from the live dragonfly.xyz stylesheet
// (_nuxt/style.DuqeMWQf.css): --black #000, --dark-grey #0f0f0f,
// --mid-grey #7d7d7d, --off-white #f2f2f2, --orange #fa4c14,
// --pink #ec39b6, --purple #5014fa.
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Neue Haas Grotesk Display"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Inter', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        // dragonfly core
        df: {
          black: "#000000",
          dark: "#0f0f0f",
          mid: "#7d7d7d",
          off: "#f2f2f2",
          orange: "#fa4c14",
          pink: "#ec39b6",
          purple: "#5014fa",
        },
        // keep legacy names so existing pages don't explode
        ink: {
          950: "#000000",
          900: "#0a0a0a",
          850: "#0f0f0f",
          800: "#151515",
          700: "#1f1f1f",
        },
        brand: {
          50: "#f3eeff",
          100: "#e6dcff",
          200: "#c9b4ff",
          300: "#a688ff",
          400: "#8455ff",
          500: "#5014fa",
          600: "#4610df",
          700: "#380bb0",
        },
        gold: { 400: "#fa4c14", 500: "#ec39b6" },
      },
      letterSpacing: {
        tightest: "-0.045em",
      },
      boxShadow: {
        glow: "0 0 0 1px rgba(80,20,250,0.25), 0 30px 80px -30px rgba(80,20,250,0.55)",
        card: "0 20px 60px -30px rgba(0,0,0,0.95)",
      },
      transitionTimingFunction: {
        // the exact curves dragonfly ships
        df: "cubic-bezier(0.77, 0, 0.175, 1)",
        "df-out": "cubic-bezier(0.215, 0.61, 0.355, 1)",
        "df-back": "cubic-bezier(0.68, -0.55, 0.265, 1.55)",
      },
      keyframes: {
        "fade-up": { "0%": { opacity: 0, transform: "translateY(12px)" }, "100%": { opacity: 1, transform: "translateY(0)" } },
        "scale-in": { "0%": { opacity: 0, transform: "scale(0.96)" }, "100%": { opacity: 1, transform: "scale(1)" } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        marquee: { "0%": { transform: "translateX(0)" }, "100%": { transform: "translateX(-50%)" } },
      },
      animation: {
        "fade-up": "fade-up 0.5s cubic-bezier(0.22,1,0.36,1) both",
        "scale-in": "scale-in 0.25s ease-out both",
        marquee: "marquee 28s linear infinite",
      },
    },
  },
  plugins: [],
};
