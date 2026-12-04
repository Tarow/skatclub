import { overwriteGetLocale, overwriteSetLocale, type Locale } from '../paraglide/runtime.js';
import { detectLocale } from './locale';

export type { Locale };

const KEY = 'skatclub.locale';
const CHOSEN_KEY = 'skatclub.localeChosenSignedOut';

function stored(key = KEY): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

let current = $state<Locale>(detectLocale(stored(), navigator.languages ?? [navigator.language]));
// the person picked a language while signed out; signing in keeps that choice.
// stored because OIDC sign-in leaves the page, and kept until the account has saved it
let chosenSignedOut = stored(CHOSEN_KEY) === '1';

function setChosenSignedOut(v: boolean) {
  chosenSignedOut = v;
  try {
    if (v) localStorage.setItem(CHOSEN_KEY, '1');
    else localStorage.removeItem(CHOSEN_KEY);
  } catch {
    /* storage blocked: the flag lasts for this visit */
  }
}

function apply(l: Locale) {
  current = l;
  document.documentElement.lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
}

// messages read getLocale(); returning $state makes every m.*() call in a template reactive
overwriteGetLocale(() => current);
overwriteSetLocale((l) => apply(l));
document.documentElement.lang = current;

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

export { collator, dateFmt, genitive, listNames, numFmt, relTime, rich } from './format';
