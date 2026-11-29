import { describe, expect, it } from 'vitest';
import { rich } from './format';
import { detectLocale } from './locale';

describe('detectLocale', () => {
  it('prefers a stored choice', () => {
    expect(detectLocale('en', ['de-DE'])).toBe('en');
    expect(detectLocale('de', ['en-US'])).toBe('de');
  });

  it('takes the first supported browser language', () => {
    expect(detectLocale(null, ['de-AT', 'en'])).toBe('de');
    expect(detectLocale(null, ['fr-FR', 'en-GB', 'de'])).toBe('en');
    expect(detectLocale('xx', ['DE'])).toBe('de');
  });

  it('falls back to English for other languages', () => {
    expect(detectLocale(null, ['fr-FR', 'pl'])).toBe('en');
    expect(detectLocale(null, [])).toBe('en');
  });
});

describe('messages', () => {
  const files = import.meta.glob<Record<string, unknown>>('../../messages/*/*.json', {
    eager: true,
    import: 'default',
  });
  const keysOf = (locale: string) => {
    const keys = new Map<string, string>();
    for (const [path, data] of Object.entries(files)) {
      const [, l, area] = path.match(/messages\/(\w+)\/(\w+)\.json$/)!;
      if (l !== locale) continue;
      for (const k of Object.keys(data)) if (k !== '$schema') keys.set(k, area!);
    }
    return keys;
  };

  it('has every key in both languages, in the same area', () => {
    const de = keysOf('de');
    const en = keysOf('en');
    expect(de.size).toBeGreaterThan(400);
    expect([...de.keys()].filter((k) => !en.has(k))).toEqual([]);
    expect([...en.keys()].filter((k) => !de.has(k))).toEqual([]);
    expect([...de].filter(([k, area]) => en.get(k) !== area)).toEqual([]);
  });
});

describe('rich', () => {
  it('marks placeholder values and keeps the text around them', () => {
    expect(rich('Im Skat waren \u0001 und \u0002.', ['Kreuz Bube', 'Herz Ass'])).toEqual([
      { text: 'Im Skat waren ', bold: false },
      { text: 'Kreuz Bube', bold: true },
      { text: ' und ', bold: false },
      { text: 'Herz Ass', bold: true },
      { text: '.', bold: false },
    ]);
  });
});
