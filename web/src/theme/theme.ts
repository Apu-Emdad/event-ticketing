import {
  Badge,
  Checkbox,
  createTheme,
  Input,
  type CSSVariablesResolver,
  type MantineColorsTuple,
} from '@mantine/core';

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

const fontFamily = 'Geist, Inter, system-ui, sans-serif';

export const theme = createTheme({
  primaryColor: 'brand',
  primaryShade: 6,
  colors: { brand },
  black: '#17171f',
  fontFamily,
  headings: { fontFamily, fontWeight: '600' },
  defaultRadius: 'md',
  radius: { md: '8px', lg: '12px' },
  components: {
    Badge: Badge.extend({ styles: { root: { textTransform: 'none' } } }),
    // 3:1 contrast on the empty box
    Checkbox: Checkbox.extend({
      styles: { root: { '--mantine-color-gray-4': 'var(--app-field)' } },
    }),
    // 3:1 contrast on field borders
    Input: Input.extend({
      styles: (_theme, props) => ({
        wrapper: props.error ? {} : { '--input-bd': 'var(--app-field)' },
      }),
    }),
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
    '--app-off': '#ececf1',
    '--app-held': '#7d4600',
    '--app-held-bg': '#fdf0d9',
    '--app-field': '#8a8c9b',
    '--app-accent': '#4338ca',
  },
  dark: {},
});
