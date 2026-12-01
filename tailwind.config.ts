import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
      colors: {
        ink: {
          950: "#0a0a0f",
          900: "#121218",
          850: "#17171f",
          800: "#1e1e28",
          700: "#2a2a36",
          600: "#3a3a4a",
        },
        accent: {
          DEFAULT: "#8b5cf6",
          hover: "#7c3aed",
        },
      },
    },
  },
  plugins: [],
};

export default config;
