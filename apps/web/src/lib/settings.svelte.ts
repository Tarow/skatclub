import { type Card, type GameType, sortHand } from '@skat/engine';
import { DECKS, type DeckDef, type DeckId } from './deck';
import { applyTheme, isTheme, type ThemeId } from './theme';

export type HighCard = 'left' | 'right';

const KEY = 'skatclub.settings';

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
    return parse(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
  } catch {
    return parse({});
  }
}

const initial = load();

class Settings {
  deckId = $state(initial.deck);
  theme = $state(initial.theme);
  reducedMotion = $state(initial.reducedMotion);
  doubleTap = $state(initial.doubleTap);
  turnSound = $state(initial.turnSound);
  highlightPlayable = $state(initial.highlightPlayable);
  highCard = $state(initial.highCard);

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
    if (patch.deck) this.deckId = patch.deck;
    if (patch.theme) this.theme = patch.theme;
    if (patch.reducedMotion !== undefined) this.reducedMotion = patch.reducedMotion;
    if (patch.doubleTap !== undefined) this.doubleTap = patch.doubleTap;
    if (patch.turnSound !== undefined) this.turnSound = patch.turnSound;
    if (patch.highlightPlayable !== undefined) this.highlightPlayable = patch.highlightPlayable;
    if (patch.highCard) this.highCard = patch.highCard;
    localStorage.setItem(
      KEY,
      JSON.stringify({
        deck: this.deckId,
        theme: this.theme,
        reducedMotion: this.reducedMotion,
        doubleTap: this.doubleTap,
        turnSound: this.turnSound,
        highlightPlayable: this.highlightPlayable,
        highCard: this.highCard,
      }),
    );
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
