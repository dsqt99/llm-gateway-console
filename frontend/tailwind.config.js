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
        brand: {
          DEFAULT: "#4E5BD6",
          hover: "#404BC2",
          soft: "#EEF0FC",
          border: "#C7CEF5",
        },
        rail: {
          DEFAULT: "#14161B",
          hover: "#1B1E26",
          active: "#222631",
          border: "#2E3444",
        },
      },
    },
  },
  plugins: [],
};
