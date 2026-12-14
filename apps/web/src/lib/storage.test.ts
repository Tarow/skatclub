import { describe, expect, it } from 'vitest';
import indexHtml from '../../index.html?raw';
import { STORAGE_KEY } from './storage';
import { THEMES } from './theme';

describe('index.html theme script', () => {
  it('reads the settings key the app writes', () => {
    expect(indexHtml).toContain(`localStorage.getItem('${STORAGE_KEY.settings}')`);
  });

  it('knows every theme except the default', () => {
    const listed = /\^\(([a-z|]+)\)\$/.exec(indexHtml)?.[1]?.split('|');
    expect(listed).toEqual(THEMES.filter((t) => t !== 'standard'));
  });
});
