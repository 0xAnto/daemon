import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        daemon: {
          50: '#fdf8ef',
          100: '#faefd6',
          200: '#f4dcac',
          300: '#edc477',
          400: '#e5a94a',
          500: '#de9329',
          600: '#c87520',
          700: '#a7571d',
          800: '#87441f',
          900: '#6e391c',
          950: '#3d1c0c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
