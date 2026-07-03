/**
 * Nuxt UI theme entry.
 *
 * Routes every `color="primary"` / `color="gray"` usage to the design-system
 * palette (slate neutrals + blue primary) so primitives stay in sync with the
 * tokens declared in `style.css`.
 *
 * @see https://ui.nuxt.com/getting-started/theme
 */
export default defineAppConfig({
  ui: {
    primary: 'blue',
    gray: 'slate',
    icons: {
      // Align the few dynamic UIcon lookups to lucide (the icon set already
      // used throughout the codebase).
      dynamic: true,
    },
    // Base component defaults — kept minimal; most styling lives in style.css.
    button: {
      default: {
        size: 'sm',
      },
    },
    card: {
      base: 'shadow-sm',
      body: {
        base: 'divide-y divide-slate-100 dark:divide-slate-800',
      },
    },
    input: {
      base: 'form-input transition-colors duration-150',
    },
    modal: {
      base: 'relative',
    },
  },
});
