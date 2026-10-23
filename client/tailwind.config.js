/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F8FAFC',
          100: '#F1F5F9',
          800: '#1E293B',
          900: '#0F172A',
          950: '#020617',
        },
        teal: {
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
        },
        brand: {
          primary: '#0F172A',
          teal: '#0D9488',
          bg: '#F8FAFC',
          surface: '#FFFFFF',
          border: '#E2E8F0',
          warning: '#F59E0B',
          danger: '#EF4444',
          success: '#10B981',
        }
      },
    },
  },
  plugins: [],
}
