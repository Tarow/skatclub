export const THEMES = ['standard', 'klassik', 'nacht', 'riso', 'kneipe', 'swiss', 'neon', 'sorbet'] as const;
export type ThemeId = (typeof THEMES)[number];

const THEME_SET: ReadonlySet<unknown> = new Set(THEMES);
export const isTheme = (v: unknown): v is ThemeId => THEME_SET.has(v);

/* Only the active theme's fonts are fetched. Archivo is always bundled: Standard and the card faces use it. */
const FONTS: Record<ThemeId, () => Promise<unknown>[]> = {
  standard: () => [],
  klassik: () => [
    import('@fontsource-variable/playfair-display/wght.css'),
    import('@fontsource-variable/source-serif-4/wght.css'),
  ],
  nacht: () => [import('@fontsource-variable/space-grotesk/wght.css'), import('@fontsource-variable/inter/wght.css')],
  riso: () => [import('@fontsource-variable/bricolage-grotesque/wght.css')],
  kneipe: () => [import('@fontsource-variable/fraunces/wght.css'), import('@fontsource-variable/work-sans/wght.css')],
  swiss: () => [import('@fontsource-variable/instrument-sans/wght.css')],
  neon: () => [
    import('@fontsource/chakra-petch/500.css'),
    import('@fontsource/chakra-petch/600.css'),
    import('@fontsource/chakra-petch/700.css'),
    import('@fontsource-variable/rubik/wght.css'),
  ],
  sorbet: () => [import('@fontsource-variable/fredoka/wght.css'), import('@fontsource-variable/nunito/wght.css')],
};

/** Standard is the default when no data-theme is set; public/theme.js applies the stored theme before first paint. */
export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === 'standard') delete root.dataset.theme;
  else root.dataset.theme = id;
  void Promise.all(FONTS[id]());
  const table = getComputedStyle(root).getPropertyValue('--table').trim();
  if (table) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', table);
}
