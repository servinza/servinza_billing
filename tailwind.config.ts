import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "400px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
      "2xl": "1536px",
    },
    extend: {
      colors: {
        ink: "#13294F",       // deep royal-navy — from the DOW/DUHS crest blue
        parchment: "#F2F6FC", // cool paper background
        brass: "#1D5E9C",     // royal-blue accent (crest blue, primary highlight)
        rust: "#8C4A34",      // stamp-red accent (pending/alert)
        moss: "#3F5B45",      // approved/paid green
        line: "#D7E1EF",      // hairline rule color
        slate: "#57708F",
      },
      fontFamily: {
        display: ["var(--font-display)"],
        body: ["var(--font-body)"],
        mono: ["var(--font-mono)"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(19,41,79,0.06), 0 8px 24px -12px rgba(19,41,79,0.15)",
      },
    },
  },
  plugins: [],
};
export default config;
