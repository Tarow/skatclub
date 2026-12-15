// applies the stored theme before first paint (STORAGE_KEY.settings in lib/storage.ts, THEMES in lib/theme.ts; checked by lib/storage.test.ts)
try {
  const t = JSON.parse(localStorage.getItem('skatclub.settings') || '{}').theme;
  if (/^(klassik|nacht|riso|kneipe|swiss|neon|sorbet)$/.test(t)) document.documentElement.dataset.theme = t;
} catch {
  // unreadable settings keep the default theme
}
