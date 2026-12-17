/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Geist", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
        mono: ["Geist Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        canvas: {
          light: "#FAFAFA",
          dark: "#0A0A0B",
        },
        surface: {
          light: "#FFFFFF",
          dark: "#111113",
        },
        subtle: {
          light: "#F5F5F3",
          dark: "#161619",
        },
        rail: {
          light: "#F4F4F2",
          dark: "#0D0D0F",
        },
        signal: {
          DEFAULT: "#0D9488",
          dark: "#2DD4BF",
          soft: "#F0FDFA",
        },
      },
    },
  },
  plugins: [],
};
