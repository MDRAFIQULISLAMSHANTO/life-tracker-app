/**
 * The Livio look: every colour, radius and control height of the app.
 * livio.css and livio.js are built from this file. After a change:
 *
 *   npx @astryxdesign/cli@0.7.36 theme build src/theme/livioTheme.ts
 */
import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral/built';

const FONT = 'var(--font-jakarta)';
const FALLBACKS = 'system-ui, -apple-system, sans-serif';

export const livioTheme = defineTheme({
  name: 'livio',
  extends: neutralTheme,
  typography: {
    body: { family: FONT, fallbacks: FALLBACKS },
    heading: { family: FONT, fallbacks: FALLBACKS },
  },
  tokens: {
    '--color-accent': ['#4f46e5', '#625bf0'],
    '--color-on-accent': ['#ffffff', '#ffffff'],
    '--color-accent-muted': ['#4f46e517', '#8f8aff29'],
    '--color-text-accent': ['#4338ca', '#aaa6ff'],
    '--color-icon-accent': ['#4f46e5', '#aaa6ff'],
    '--color-background-body': ['#f4f5f8', '#0f1116'],
    '--color-background-surface': ['#ffffff', '#171a22'],
    '--color-background-card': ['#ffffff', '#1a1d26'],
    '--color-background-popover': ['#ffffff', '#20242e'],
    '--color-background-muted': ['#f1f2f6', '#ffffff0d'],
    '--color-text-primary': ['#14161f', '#eceef4'],
    '--color-text-secondary': ['#565c6e', '#a4abbd'],
    '--color-border': ['#14161f17', '#ffffff17'],
    '--color-border-control': ['#14161f33', '#ffffff33'],
    '--radius-element': '10px',
    '--radius-container': '14px',
    // Big enough for a thumb.
    '--size-element-sm': '36px',
    '--size-element-md': '44px',
    '--size-element-lg': '50px',
  },
  components: {
    button: {
      base: { fontWeight: '700' },
    },
    'segmented-control-item': {
      selected: { backgroundColor: 'var(--pill)' },
    },
    'side-nav-item': {
      selected: { backgroundColor: 'var(--color-accent-muted)', color: 'var(--color-text-accent)' },
    },
  },
});
