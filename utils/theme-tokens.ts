/**
 * Single source of truth for color hex values used across:
 *  - `style.css` CSS custom properties (runtime theme)
 *  - `config/shared-grid-options.ts` AG Grid `themeQuartz.withParams(...)`
 *
 * Keeping these in one module prevents the three theme layers from drifting
 * (the exact problem this redesign fixes). Prefer the CSS variables / Tailwind
 * aliases when authoring components; only reach for this file when a hex value
 * is unavoidable (e.g. AG Grid's withParams which accepts hex only).
 */

export const palette = {
  /** Primary brand blue (Linear / Vercel inspired). */
  primary: {
    50: '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#2563eb',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
    950: '#172554',
  },
  /** Neutral slate (gray scale for backgrounds, text, borders). */
  slate: {
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
    950: '#020617',
  },
  /** Semantic colors (mapped to Tailwind rose/green/amber for clarity). */
  success: { 50: '#f0fdf4', 500: '#22c55e', 600: '#16a34a', 700: '#15803d' },
  warning: { 50: '#fffbeb', 500: '#f59e0b', 600: '#d97706', 700: '#b45309' },
  danger: { 50: '#fef2f2', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c' },
} as const;

/** Resolved light-mode tokens consumed by AG Grid + style.css. */
export const tokens = {
  bg: palette.slate[50],
  bgElevated: '#ffffff',
  bgSubtle: palette.slate[100],
  text: palette.slate[900],
  textSecondary: palette.slate[600],
  textMuted: palette.slate[400],
  border: palette.slate[200],
  borderStrong: palette.slate[300],
  primary: palette.primary[600],
  primaryHover: palette.primary[700],
  primaryMuted: palette.primary[50],
  success: palette.success[600],
  successMuted: palette.success[50],
  warning: palette.warning[600],
  warningMuted: palette.warning[50],
  danger: palette.danger[600],
  dangerMuted: palette.danger[50],
  fontFamily: 'Inter, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
  fontMono: '"JetBrains Mono", "SF Mono", "Fira Code", "Roboto Mono", monospace',
} as const;

/** Dark-mode counterparts. */
export const tokensDark = {
  bg: palette.slate[950],
  bgElevated: palette.slate[900],
  bgSubtle: palette.slate[800],
  text: palette.slate[100],
  textSecondary: palette.slate[300],
  textMuted: palette.slate[500],
  border: palette.slate[800],
  borderStrong: palette.slate[700],
  primary: palette.primary[500],
  primaryHover: palette.primary[400],
  primaryMuted: 'rgba(37, 99, 235, 0.15)',
  success: palette.success[500],
  successMuted: 'rgba(34, 197, 94, 0.15)',
  warning: palette.warning[500],
  warningMuted: 'rgba(245, 158, 11, 0.15)',
  danger: palette.danger[500],
  dangerMuted: 'rgba(239, 68, 68, 0.15)',
} as const;
