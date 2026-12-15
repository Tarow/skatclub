/** localStorage keys; public/theme.js reads `settings` before first paint and repeats it (see storage.test.ts) */
export const STORAGE_KEY = {
  settings: 'skatclub.settings',
  locale: 'skatclub.locale',
  /** the person picked a language while signed out */
  localeChosenSignedOut: 'skatclub.localeChosenSignedOut',
} as const;
type Key = (typeof STORAGE_KEY)[keyof typeof STORAGE_KEY];

/** null when nothing is stored or storage is blocked */
export function readStored(key: Key): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** null removes; with storage blocked the value lasts for this visit only */
export function writeStored(key: Key, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked */
  }
}
