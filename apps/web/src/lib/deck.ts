import type { Card, GameType, HandResult, Rank, Suit } from '@skat/engine';
import { rankOf, suitOf } from '@skat/engine';

export type DeckId = 'french' | 'german';

export interface DeckDef {
  id: DeckId;
  name: string;
  description: string;
  suits: Record<Suit, { name: string; color: string }>;
  ranks: Record<Rank, { label: string; name: string }>;
}

const numeric = { '7': { label: '7', name: 'Sieben' }, '8': { label: '8', name: 'Acht' }, '9': { label: '9', name: 'Neun' }, '10': { label: '10', name: 'Zehn' } };

/** Engine suits are C/S/H/D; each deck maps them onto its own names and symbols. */
export const DECKS: Record<DeckId, DeckDef> = {
  french: {
    id: 'french',
    name: 'Französisches Blatt',
    description: 'Turnierbild mit Kreuz, Pik, Herz und Karo in vier Farben.',
    suits: {
      C: { name: 'Kreuz', color: 'var(--suit-kreuz)' },
      S: { name: 'Pik', color: 'var(--suit-pik)' },
      H: { name: 'Herz', color: 'var(--suit-herz)' },
      D: { name: 'Karo', color: 'var(--suit-karo)' },
    },
    ranks: {
      ...numeric,
      J: { label: 'B', name: 'Bube' },
      Q: { label: 'D', name: 'Dame' },
      K: { label: 'K', name: 'König' },
      A: { label: 'A', name: 'Ass' },
    },
  },
  german: {
    id: 'german',
    name: 'Deutsches Blatt',
    description: 'Eichel, Grün, Herz und Schellen mit Unter und Ober.',
    suits: {
      C: { name: 'Eichel', color: 'var(--suit-eichel)' },
      S: { name: 'Grün', color: 'var(--suit-gruen)' },
      H: { name: 'Herz', color: 'var(--suit-herz-de)' },
      D: { name: 'Schellen', color: 'var(--suit-schellen)' },
    },
    ranks: {
      ...numeric,
      J: { label: 'U', name: 'Unter' },
      Q: { label: 'O', name: 'Ober' },
      K: { label: 'K', name: 'König' },
      A: { label: 'A', name: 'Daus' },
    },
  },
};

/** Second ink of the two-tone German suit signs (Schellen band, Eichel cup); other suits are single-colour. */
export function suitTone(suit: Suit, deck: DeckId): string {
  if (deck === 'german' && suit === 'D') return 'var(--suit-herz-de)';
  if (deck === 'german' && suit === 'C') return 'var(--court-gold-deep)';
  return DECKS[deck].suits[suit].color;
}

export function cardName(card: Card, deck: DeckDef): string {
  return `${deck.suits[suitOf(card)].name} ${deck.ranks[rankOf(card)].name}`;
}

export function gameName(g: GameType, deck: DeckDef): string {
  switch (g.kind) {
    case 'suit':
      return deck.suits[g.trump].name;
    case 'grand':
      return 'Grand';
    case 'null':
      return 'Null';
    case 'ramsch':
      return 'Ramsch';
  }
}

/** One-line description of a finished hand, in the viewer's deck terminology. */
export function describeResult(r: HandResult, seatName: (seat: number) => string, deck: DeckDef): string {
  if (r.kind === 'passed') return 'Eingepasst';
  if (r.kind === 'ramsch') {
    if (r.durchmarsch !== null) return `Ramsch: Durchmarsch von ${seatName(r.durchmarsch)}`;
    const jf = r.jungfrau ? `, Jungfrau${r.jungfrau > 1 ? ` ×${r.jungfrau}` : ''}` : '';
    return `Ramsch: ${r.losers.map(seatName).join(' und ')} mit ${r.points[r.losers[0]!]} Augen${jf}`;
  }
  const a = r.announcements;
  const parts = [
    gameName(r.game, deck),
    a.hand && 'Hand',
    a.ouvert ? 'Ouvert' : a.schwarz ? 'Schwarz angesagt' : a.schneider && 'Schneider angesagt',
    r.kontra !== null && 'Kontra',
    r.re && 'Re',
  ].filter(Boolean);
  const outcome = r.won ? 'gewonnen' : r.overbid ? 'überreizt' : 'verloren';
  const pts = r.game.kind === 'null' ? '' : ` mit ${r.declarerPoints}`;
  return `${seatName(r.declarer)}: ${parts.join(' ')} ${outcome}${pts}`;
}
