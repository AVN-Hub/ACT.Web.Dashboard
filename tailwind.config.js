/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#1A1B23',
        graphite: '#23242E',
        graphiteAlt: '#2C2D3A',
        lavender: '#8E7CF0',
        lavenderSoft: '#2E2A4A',
        sage: '#8AC985',
        butter: '#FCD574',
        blush: '#FFAEC6',
        brand: '#5E4ED8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
