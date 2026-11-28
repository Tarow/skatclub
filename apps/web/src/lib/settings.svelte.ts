import { DECKS, type DeckDef, type DeckId } from './deck';

const KEY = 'skatclub.settings';

interface Stored {
  deck: DeckId;
  reducedMotion: boolean;
}

function load(): Stored {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { deck: s.deck === 'german' ? 'german' : 'french', reducedMotion: !!s.reducedMotion };
  } catch {
    return { deck: 'french', reducedMotion: false };
  }
}

class Settings {
  deckId = $state<DeckId>('french');
  reducedMotion = $state(false);

  constructor() {
    const s = load();
    this.deckId = s.deck;
    this.reducedMotion = s.reducedMotion;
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
    localStorage.setItem(KEY, JSON.stringify({ deck: this.deckId, reducedMotion: this.reducedMotion }));
    this.apply();
  }

  private apply() {
    document.documentElement.dataset.motion = this.reducedMotion ? 'reduced' : 'full';
  }
}

export const settings = new Settings();
