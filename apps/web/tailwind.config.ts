import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Monochrome "accent" ramp — cool, desaturated silver.
        // Replaces the old amber brand so every legacy `daemon-*` reference
        // resolves to a calm neutral. White is the real interactive accent.
        daemon: {
          50: '#f5f6f7',
          100: '#e9eaec',
          200: '#d3d5d9',
          300: '#b2b6bd',
          400: '#9398a1',
          500: '#767b85',
          600: '#5b606a',
          700: '#454952',
          800: '#2c2f35',
          900: '#1a1c20',
          950: '#0e0f12',
        },
      },
      fontFamily: {
        sans: ['Hanken Grotesk', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        'drawer-in': {
          from: { opacity: '0', transform: 'translateX(8px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        'drawer-in': 'drawer-in 0.25s cubic-bezier(0.22,1,0.36,1)',
      },
    },
  },
  plugins: [],
} satisfies Config
