import { type Card, type GameType, sortHand } from '@skat/engine';
import { DECKS, type DeckDef, type DeckId } from './deck';
import { applyTheme, isTheme, type ThemeId } from './theme';

export type HighCard = 'left' | 'right';

/** index.html reads the theme from here before first paint, so keep the key and the `theme` field in sync there */
export const SETTINGS_KEY = 'skatclub.settings';

interface Stored {
  deck: DeckId;
  theme: ThemeId;
  reducedMotion: boolean;
  /** on: double-tap plays a card; off: a tap selects and the button plays */
  doubleTap: boolean;
  turnSound: boolean;
  /** on: playable cards are lifted and the others dimmed */
  highlightPlayable: boolean;
  /** left: highest card on the left; right: the sorted hand mirrored */
  highCard: HighCard;
}

function parse(s: Partial<Record<keyof Stored, unknown>>): Stored {
  return {
    deck: s.deck === 'german' ? 'german' : 'french',
    theme: isTheme(s.theme) ? s.theme : 'standard',
    reducedMotion: !!s.reducedMotion,
    doubleTap: s.doubleTap !== false,
    turnSound: s.turnSound !== false,
    highlightPlayable: s.highlightPlayable !== false,
    highCard: s.highCard === 'right' ? 'right' : 'left',
  };
}

function load(): Stored {
  try {
    return parse(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}'));
  } catch {
    return parse({});
  }
}

class Settings {
  #v = $state<Stored>(load());

  get deckId() {
    return this.#v.deck;
  }
  get theme() {
    return this.#v.theme;
  }
  get reducedMotion() {
    return this.#v.reducedMotion;
  }
  get doubleTap() {
    return this.#v.doubleTap;
  }
  get turnSound() {
    return this.#v.turnSound;
  }
  get highlightPlayable() {
    return this.#v.highlightPlayable;
  }
  get highCard() {
    return this.#v.highCard;
  }

  constructor() {
    this.apply();
  }

  get deck(): DeckDef {
    return DECKS[this.deckId];
  }

  /** true when either the OS or the in-app setting asks for less motion */
  get motionOff(): boolean {
    return this.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  set(patch: Partial<Stored>) {
    this.#v = parse({ ...this.#v, ...patch });
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.#v));
    this.apply();
  }

  private apply() {
    document.documentElement.dataset.motion = this.reducedMotion ? 'reduced' : 'full';
    applyTheme(this.theme);
  }
}

export const settings = new Settings();

/** The hand in display order: sorted for the game, mirrored when the highest card goes right. */
export function displayHand(cards: readonly Card[], g?: GameType): Card[] {
  const sorted = sortHand(cards, g);
  return settings.highCard === 'right' ? sorted.reverse() : sorted;
}
