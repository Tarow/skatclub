import { DECKS, type DeckDef, type DeckId } from './deck';

const KEY = 'skatclub.settings';

interface Stored {
  deck: DeckId;
  reducedMotion: boolean;
  /** on: double-tap plays a card; off: a tap selects and the button plays */
  doubleTap: boolean;
  turnSound: boolean;
}

function load(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return {
      deck: s.deck === 'german' ? 'german' : 'french',
      reducedMotion: !!s.reducedMotion,
      doubleTap: !!s.doubleTap,
      turnSound: s.turnSound !== false,
    };
  } catch {
    return { deck: 'french', reducedMotion: false, doubleTap: false, turnSound: true };
  }
}

class Settings {
  deckId = $state<DeckId>('french');
  reducedMotion = $state(false);
  doubleTap = $state(false);
  turnSound = $state(true);

  constructor() {
    const s = load();
    this.deckId = s.deck;
    this.reducedMotion = s.reducedMotion;
    this.doubleTap = s.doubleTap;
    this.turnSound = s.turnSound;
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
    if (patch.reducedMotion !== undefined) this.reducedMotion = patch.reducedMotion;
    if (patch.doubleTap !== undefined) this.doubleTap = patch.doubleTap;
    if (patch.turnSound !== undefined) this.turnSound = patch.turnSound;
    localStorage.setItem(
      KEY,
      JSON.stringify({
        deck: this.deckId,
        reducedMotion: this.reducedMotion,
        doubleTap: this.doubleTap,
        turnSound: this.turnSound,
      }),
    );
    this.apply();
  }

  private apply() {
    document.documentElement.dataset.motion = this.reducedMotion ? 'reduced' : 'full';
  }
}

export const settings = new Settings();
