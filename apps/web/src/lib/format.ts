import { m } from '../paraglide/messages.js';
import { getLocale } from '../paraglide/runtime.js';

const tag = () => (getLocale() === 'de' ? 'de-DE' : 'en-GB');
// Intl objects are costly to build; keep one per locale and options
const cache = new Map<string, unknown>();
function cached<T>(kind: string, opts: object | undefined, make: (tag: string) => T): T {
  const k = `${kind}|${getLocale()}|${JSON.stringify(opts ?? {})}`;
  if (!cache.has(k)) cache.set(k, make(tag()));
  return cache.get(k) as T;
}

export const dateFmt = (opts?: Intl.DateTimeFormatOptions) =>
  cached('date', opts, (t) => new Intl.DateTimeFormat(t, opts));
export const numFmt = (opts?: Intl.NumberFormatOptions) => cached('num', opts, (t) => new Intl.NumberFormat(t, opts));
export const relTime = () => cached('rel', undefined, (t) => new Intl.RelativeTimeFormat(t, { numeric: 'auto' }));
export const collator = () => cached('coll', undefined, (t) => new Intl.Collator(t));
const stripDot = (s: string) => s.replace(/\.$/, '');
/** "Do" / "Thu" */
export const weekday = (t: number) => stripDot(dateFmt({ weekday: 'short' }).format(t));
/** "Do 3. Dezember" / "Thu 3 December" */
export const longDate = (t: number) => `${weekday(t)} ${dateFmt({ day: 'numeric', month: 'long' }).format(t)}`;
/** "Anna und Heinz" / "Anna and Heinz" */
export const listNames = (names: string[]) =>
  cached('list', undefined, (t) => new Intl.ListFormat(t, { type: 'conjunction' })).format(names);

/**
 * Splits a translated sentence so its placeholders can be styled: pass '\u0001', '\u0002' … as the
 * message's values, then the real values here. Keeps the word order of each language.
 */
export function rich(text: string, values: string[]): { text: string; bold: boolean }[] {
  const parts: { text: string; bold: boolean }[] = [];
  let plain = '';
  for (const ch of text) {
    const i = ch.charCodeAt(0) - 1;
    if (i >= 0 && i < values.length) {
      if (plain) parts.push({ text: plain, bold: false });
      parts.push({ text: values[i]!, bold: true });
      plain = '';
    } else plain += ch;
  }
  if (plain) parts.push({ text: plain, bold: false });
  return parts;
}

/** "Heinz’" / "Annas" (de), "Heinz’s" / "Anna’s" (en): the name as the owner of what follows */
export function genitive(name: string): string {
  if (getLocale() !== 'de') return `${name}’s`;
  return /(s|ß|x|z|ce)$/i.test(name) ? `${name}’` : `${name}s`;
}

/** "gerade eben", "heute", "gestern", "vor 3 Monaten", "noch nie" */
export function ago(ts: number | null | undefined): string {
  if (!ts) return m.time_never();
  const s = (Date.now() - ts) / 1000;
  if (s < 120) return m.time_just_now();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (ts >= start.getTime()) return m.time_today();
  const rtf = relTime();
  const days = Math.ceil((start.getTime() - ts) / 86_400_000);
  if (days < 7) return rtf.format(-days, 'day');
  if (days < 60) return rtf.format(-Math.round(days / 7), 'week');
  if (days < 365) return rtf.format(-Math.round(days / 30), 'month');
  return rtf.format(-Math.round(days / 365), 'year');
}
