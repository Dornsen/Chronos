// App themes. The ids match theme/themes.js and [data-theme="..."] in styles/tokens.css.
// card / box / boxText / line are the thumbnail colors in the profile panel.
export const THEMES = [
  {
    id: 'graphite', name: 'Graphite & Blush', card: '#1b1b1e', box: '#f4b8e4', boxText: '#1b1b1e', line: '#f2f0f2',
  },
  {
    id: 'paper', name: 'Paper & Cobalt', card: '#ecebe4', box: '#2433ff', boxText: '#ffffff', line: '#17171a',
  },
  {
    id: 'uv', name: 'Charcoal & Ultraviolet', card: '#17161c', box: '#a78bfa', boxText: '#17161c', line: '#ece9f4',
  },
  {
    id: 'bone', name: 'Bone & Black', card: '#efece3', box: '#0e0e0e', boxText: '#efece3', line: '#0e0e0e',
  },
  {
    id: 'speechless', name: 'Speechless', card: '#1e1e1e', box: '#9db4d6', boxText: '#1e1e1e', line: '#eaeaea',
  },
  {
    id: 'mint', name: 'Mint & Lilac', card: '#dcefe5', box: '#b79df0', boxText: '#16231c', line: '#16231c',
  },
];

// Which theme to use when the OS is in light mode and "Follow system" is on
export const LIGHT_SYSTEM_THEME = 'paper';

// ...and which one when the OS is in dark mode
export const DARK_SYSTEM_THEME = 'graphite';
