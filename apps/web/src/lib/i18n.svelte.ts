import { overwriteGetLocale, overwriteSetLocale, type Locale } from '../paraglide/runtime.js';
import { detectLocale } from './locale';

export type { Locale };

const KEY = 'skatclub.locale';

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

let current = $state<Locale>(detectLocale(stored(), navigator.languages ?? [navigator.language]));
/** the person picked a language while signed out; signing in keeps that choice */
let chosenSignedOut = false;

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
  if (!signedIn) chosenSignedOut = true;
  apply(l);
}

/** after /api/me: returns the locale to store on the account, or null if nothing to save */
export function reconcileAccountLocale(account: Locale | null): Locale | null {
  if (account === null || chosenSignedOut) {
    chosenSignedOut = false;
    return account === current ? null : current;
  }
  if (account !== current) apply(account);
  return null;
}

export { collator, dateFmt, listNames, numFmt, relTime, rich } from './format';
