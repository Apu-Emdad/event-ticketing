import {
  Badge,
  createTheme,
  type CSSVariablesResolver,
  type MantineColorsTuple,
} from '@mantine/core';

// shade 6 is the light accent, shade 5 the dark one
const brand: MantineColorsTuple = [
  '#eeedfb',
  '#dddafa',
  '#c2bdf8',
  '#aaa5ff',
  '#8079f0',
  '#5b52e0',
  '#4338ca',
  '#3a30b2',
  '#2f2792',
  '#25234a',
];

// from lightest text to page background
const dark: MantineColorsTuple = [
  '#ededf2',
  '#c9cad6',
  '#a3a5b4',
  '#747686',
  '#2a2c36',
  '#292b35',
  '#1c1d25',
  '#17181e',
  '#121318',
  '#0f1014',
];

const fontFamily = 'Geist, Inter, system-ui, sans-serif';

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: { light: 6, dark: 5 },
  colors: { brand, dark },
  black: '#17171f',
  fontFamily,
  headings: { fontFamily, fontWeight: '600' },
  defaultRadius: 'md',
  radius: { md: '8px', lg: '12px' },
  components: {
    Badge: Badge.extend({ styles: { root: { textTransform: 'none' } } }),
  },
});

export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {},
  light: {
    '--mantine-color-body': '#ffffff',
    '--mantine-color-dimmed': '#5a5c6b',
    '--mantine-color-placeholder': '#5a5c6b',
    '--mantine-color-default-border': '#e6e6ec',
    '--app-bg': '#f6f6f8',
    '--app-soft': '#f8f8fa',
    '--app-field': '#8a8c9b',
    '--app-accent': '#4338ca',
  },
  dark: {
    '--mantine-color-body': '#17181e',
    '--mantine-color-dimmed': '#a3a5b4',
    '--mantine-color-placeholder': '#a3a5b4',
    '--mantine-color-default-border': '#2a2c36',
    '--mantine-color-anchor': '#aaa5ff',
    '--app-bg': '#0f1014',
    '--app-soft': '#1c1d25',
    '--app-field': '#747686',
    '--app-accent': '#aaa5ff',
  },
});
