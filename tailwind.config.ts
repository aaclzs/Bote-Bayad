import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: 'var(--bg-base)',
        surface: {
          DEFAULT: 'var(--surface)',
          soft: 'var(--surface-soft)',
          glass: 'var(--surface-glass)',
        },
        border: {
          DEFAULT: 'var(--border)',
          strong: 'var(--border-strong)',
        },
        ink: 'var(--text)',
        strong: 'var(--text-strong)',
        muted: 'var(--text-muted)',
        subtle: 'var(--text-subtle)',
        blue: {
          50: 'var(--blue-50)',
          100: 'var(--blue-100)',
          200: 'var(--blue-200)',
          300: 'var(--blue-300)',
          400: 'var(--blue-400)',
          500: 'var(--blue-500)',
          600: 'var(--blue-600)',
          700: 'var(--blue-700)',
          900: 'var(--blue-900)',
        },
        aqua: {
          100: 'var(--aqua-100)',
          200: 'var(--aqua-200)',
          400: 'var(--aqua-400)',
        },
        ok: {
          DEFAULT: 'var(--ok)',
          bg: 'var(--ok-bg)',
          border: 'var(--ok-border)',
        },
        warn: {
          DEFAULT: 'var(--warn)',
          bg: 'var(--warn-bg)',
          border: 'var(--warn-border)',
        },
        danger: {
          DEFAULT: 'var(--danger)',
          bg: 'var(--danger-bg)',
          border: 'var(--danger-border)',
        },
        info: {
          DEFAULT: 'var(--info)',
          bg: 'var(--info-bg)',
          border: 'var(--info-border)',
        },
        neutral: {
          DEFAULT: 'var(--neutral)',
          bg: 'var(--neutral-bg)',
          border: 'var(--neutral-border)',
        },
      },
      borderRadius: {
        card: '20px',
        panel: '14px',
        btn: '12px',
      },
      boxShadow: {
        sm: '0 1px 2px rgba(23,53,107,0.06), 0 1px 1px rgba(23,53,107,0.04)',
        card: '0 8px 24px -8px rgba(45,111,224,0.14), 0 2px 6px rgba(23,53,107,0.05)',
        pop: '0 16px 40px -12px rgba(23,53,107,0.22)',
      },
      fontFamily: {
        sans: [
          '"Inter Variable"',
          'Inter',
          'system-ui',
          '-apple-system',
          '"Segoe UI"',
          'sans-serif',
        ],
      },
      fontSize: {
        'page-title': ['28px', { lineHeight: '36px', fontWeight: '650', letterSpacing: '-0.01em' }],
        'section-title': ['18px', { lineHeight: '26px', fontWeight: '600' }],
        'card-label': ['14px', { lineHeight: '20px', fontWeight: '500' }],
        kpi: ['40px', { lineHeight: '44px', fontWeight: '650', letterSpacing: '-0.01em' }],
        'kpi-compact': ['28px', { lineHeight: '32px', fontWeight: '650', letterSpacing: '-0.01em' }],
        caption: ['12.5px', { lineHeight: '18px', fontWeight: '500' }],
        'table-head': ['12px', { lineHeight: '16px', fontWeight: '600', letterSpacing: '0.04em' }],
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      backgroundImage: {
        sky: 'var(--grad-sky)',
        water: 'var(--grad-water)',
        primary: 'var(--grad-primary)',
      },
    },
  },
  plugins: [],
} satisfies Config
