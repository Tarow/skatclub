import { describe, expect, it } from 'vitest';
import themeScript from '../../public/theme.js?raw';
import { STORAGE_KEY } from './storage';
import { THEMES } from './theme';

describe('theme script', () => {
  it('reads the settings key the app writes', () => {
    expect(themeScript).toContain(`localStorage.getItem('${STORAGE_KEY.settings}')`);
  });

  it('knows every theme except the default', () => {
    const listed = /\^\(([a-z|]+)\)\$/.exec(themeScript)?.[1]?.split('|');
    expect(listed).toEqual(THEMES.filter((t) => t !== 'standard'));
  });
});
