/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        denarius: {
          dark: '#1a100a',
          card: '#2b1d12',
          gold: '#daa520',
          wood: '#8c501c',
          success: '#27ae60',
          danger: '#c0392b',
        }
      }
    },
  },
  plugins: [],
}
