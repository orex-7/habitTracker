/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Tema escuro: cinza quase preto como base.
        ink: {
          950: '#0a0a0b',
          900: '#111113',
          850: '#161618',
          800: '#1c1c1f',
          700: '#26262a',
          600: '#333338',
          400: '#8a8a93',
          300: '#b4b4bd',
          100: '#ededf0',
        },
        // Escala de intensidade do heatmap (0 vazio -> 4 cheio), ajustada ao dark.
        'heat-0': '#1c1c1f',
        'heat-1': '#0e4429',
        'heat-2': '#006d32',
        'heat-3': '#26a641',
        'heat-4': '#39d353',
      },
    },
  },
  plugins: [],
};
