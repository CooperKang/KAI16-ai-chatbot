import {defineTheme} from '@astryxdesign/core/theme';
import {neutralTheme} from '@astryxdesign/theme-neutral';

/** Astryx 부품에 교환대의 색, 글꼴, 각진 모서리를 입힌다. 값은 tokens.css에 있다. */
export const switchboardTheme = defineTheme({
  name: 'switchboard',
  extends: neutralTheme,
  tokens: {
    '--color-accent': 'var(--ink)',
    '--color-on-accent': 'var(--panel)',
    '--color-text-primary': 'var(--ink)',
    '--color-text-secondary': 'var(--ink-muted)',
    '--color-text-disabled': 'var(--ink-off)',
    '--color-text-accent': 'var(--line-blue)',
    '--color-icon-primary': 'var(--ink)',
    '--color-icon-secondary': 'var(--ink-muted)',
    '--color-background-body': 'var(--panel)',
    '--color-background-surface': 'var(--panel)',
    '--color-background-popover': 'var(--panel)',
    '--color-border': 'var(--rule)',
    '--color-border-emphasized': 'var(--ink)',
    '--font-family-body': 'var(--font-body)',
    '--font-family-heading': 'var(--font-body)',
    '--radius-inner': '0px',
    '--radius-element': '0px',
    '--radius-container': '0px',
    '--radius-page': '0px',
    '--radius-chat': '0px',
  },
});
