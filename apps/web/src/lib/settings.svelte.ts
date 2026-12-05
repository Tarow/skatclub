import { DECKS, type DeckDef, type DeckId } from './deck';
import { applyTheme, isTheme, type ThemeId } from './theme';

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
}

function load(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      deck: s.deck === 'german' ? 'german' : 'french',
      theme: isTheme(s.theme) ? s.theme : 'standard',
      reducedMotion: !!s.reducedMotion,
      doubleTap: !!s.doubleTap,
      turnSound: s.turnSound !== false,
      highlightPlayable: s.highlightPlayable !== false,
    };
  } catch {
    return {
      deck: 'french',
      theme: 'standard',
      reducedMotion: false,
      doubleTap: false,
      turnSound: true,
      highlightPlayable: true,
    };
  }
}

class Settings {
  deckId = $state<DeckId>('french');
  theme = $state<ThemeId>('standard');
  reducedMotion = $state(false);
  doubleTap = $state(false);
  turnSound = $state(true);
  highlightPlayable = $state(true);

  constructor() {
    const s = load();
    this.deckId = s.deck;
    this.theme = s.theme;
    this.reducedMotion = s.reducedMotion;
    this.doubleTap = s.doubleTap;
    this.turnSound = s.turnSound;
    this.highlightPlayable = s.highlightPlayable;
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
    localStorage.setItem(
      KEY,
      JSON.stringify({
        deck: this.deckId,
        theme: this.theme,
        reducedMotion: this.reducedMotion,
        doubleTap: this.doubleTap,
        turnSound: this.turnSound,
        highlightPlayable: this.highlightPlayable,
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
