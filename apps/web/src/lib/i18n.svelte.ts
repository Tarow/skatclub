import { overwriteGetLocale, overwriteSetLocale, type Locale } from '../paraglide/runtime.js';
import { detectLocale } from './locale';
import { STORAGE_KEY, readStored, writeStored } from './storage';

export type { Locale };

const initial = detectLocale(readStored(STORAGE_KEY.locale), navigator.languages);
let current = $state<Locale>(initial);
// the person picked a language while signed out; signing in keeps that choice.
// stored because OIDC sign-in leaves the page, and kept until the account has saved it
let chosenSignedOut = readStored(STORAGE_KEY.localeChosenSignedOut) === '1';

function setChosenSignedOut(v: boolean) {
  chosenSignedOut = v;
  writeStored(STORAGE_KEY.localeChosenSignedOut, v ? '1' : null);
}

function apply(l: Locale) {
  current = l;
  document.documentElement.lang = l;
  writeStored(STORAGE_KEY.locale, l);
}

// messages read getLocale(); returning $state makes every m.*() call in a template reactive
overwriteGetLocale(() => current);
overwriteSetLocale((l) => apply(l));
document.documentElement.lang = initial;

export const locale = () => current;

export function chooseLocale(l: Locale, signedIn: boolean) {
  setChosenSignedOut(!signedIn);
  apply(l);
}

/** after /api/me: returns the locale to store on the account (call accountLocaleSaved once stored), or null */
export function reconcileAccountLocale(account: Locale | null): Locale | null {
  if (account === null || chosenSignedOut) {
    if (account !== current) return current;
    setChosenSignedOut(false);
    return null;
  }
  if (account !== current) apply(account);
  return null;
}

export const accountLocaleSaved = () => setChosenSignedOut(false);
