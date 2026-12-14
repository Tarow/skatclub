import type { GameResult, HandView, RamschResult } from '@skat/engine';
import type { TableView } from '@skat/api';
import { describe, expect, it, vi } from 'vitest';
import type { Me } from '../../lib/api';
import { DECKS } from '../../lib/deck';
import { calcRows, contractName, contractWithMatadors, matadorText, tableModel } from './model';
import { tableStats } from './tableStats';

vi.mock('../../lib/settings.svelte', () => ({ settings: { deck: DECKS.french, highCard: 'left' } }));

const NO_ANN = { hand: false, schneider: false, schwarz: false, ouvert: false };

const game = (r: Partial<GameResult> = {}): GameResult => ({
  kind: 'game',
  declarer: 0,
  game: { kind: 'suit', trump: 'S' },
  announcements: NO_ANN,
  bid: 18,
  won: true,
  declarerPoints: 70,
  defenderPoints: 50,
  declarerTricks: 6,
  matadors: 1,
  schneider: false,
  schwarz: false,
  overbid: false,
  baseValue: 11,
  multiplier: 2,
  gameValue: 22,
  kontra: null,
  re: false,
  bock: 1,
  finalValue: 22,
  sixtySixty: false,
  tricksPlayed: 10,
  ...r,
});

const ramsch = (r: Partial<RamschResult> = {}): RamschResult => ({
  kind: 'ramsch',
  points: [50, 40, 30],
  tricks: [4, 3, 3],
  skatTo: 0,
  losers: [0],
  jungfrau: 0,
  durchmarsch: null,
  bock: 1,
  loss: 50,
  ...r,
});

const names = ['Anna', 'Heinz', 'Uwe'];
const nameAt = (s: number) => names[s]!;

describe('contract names', () => {
  it('names the game with its announcements', () => {
    expect(contractName({ kind: 'suit', trump: 'S' }, NO_ANN)).toBe('Pik');
    expect(contractName({ kind: 'grand' }, { ...NO_ANN, hand: true, schneider: true })).toBe('Grand Hand Schneider');
    expect(contractName({ kind: 'null' }, { ...NO_ANN, ouvert: true, schwarz: true })).toBe('Null Ouvert');
  });

  it('says matadors the way players do', () => {
    expect(matadorText(2)).toBe('mit 2');
    expect(matadorText(-3)).toBe('ohne 3');
    expect(contractWithMatadors(game())).toBe('Pik mit 1');
    expect(contractWithMatadors(game({ game: { kind: 'null' } }))).toBe('Null');
  });
});

describe('calcRows', () => {
  it('counts a plain suit game up from the matadors', () => {
    expect(calcRows(game(), nameAt, 'lossesOnly')).toEqual([{ label: 'Pik · mit 1, Spiel 2', op: '11 × 2 = 22' }]);
  });

  it('adds one row per factor that happened', () => {
    const r = game({ won: false, kontra: 1, re: true, bock: 2, finalValue: 176 });
    expect(calcRows(r, nameAt, 'lossesOnly').map((x) => x.op)).toEqual([
      '11 × 2 = 22',
      '× 2 = 44',
      '× 2 = 88',
      '× 2 = 176',
      '× 2 = 352',
    ]);
  });

  it('lists the levels, announced ones included', () => {
    const r = game({
      announcements: { ...NO_ANN, hand: true, schneider: true },
      schneider: true,
      multiplier: 5,
      gameValue: 55,
    });
    expect(calcRows(r, nameAt, 'lossesOnly')[0]).toEqual({
      label: 'Pik · mit 1, Spiel 2, Hand 3, Schneider 4, Schneider angesagt 5',
      op: '11 × 5 = 55',
    });
  });

  it('shows the overbid value as its own row', () => {
    const r = game({ won: false, overbid: true, bid: 30, gameValue: 33 });
    expect(calcRows(r, nameAt, 'lossesOnly').slice(1)).toEqual([
      { label: 'Überreizt · gereizt 30', op: '11 × 3 = 33' },
      { label: 'Verloren', op: '× 2 = 66' },
    ]);
  });

  it('adds the Seeger-Fabian bonus last', () => {
    expect(calcRows(game(), nameAt, 'seegerFabian').at(-1)).toEqual({ label: 'Seeger-Fabian', op: '+ 50 = 72' });
  });

  it('values Null by its table', () => {
    const r = game({ game: { kind: 'null' }, gameValue: 23, matadors: 0 });
    expect(calcRows(r, nameAt, 'lossesOnly')).toEqual([{ label: 'Null', op: '23' }]);
  });

  it('leaves out a plain Ramsch, whose Punkte row already says it', () => {
    expect(calcRows(ramsch(), nameAt, 'lossesOnly')).toEqual([]);
  });

  it('doubles a Ramsch for each Jungfrau and the Bock', () => {
    const r = ramsch({ tricks: [10, 0, 0], points: [120, 0, 0], jungfrau: 2, bock: 2, loss: 960 });
    expect(calcRows(r, nameAt, 'lossesOnly')).toEqual([
      { label: 'Anna', op: '120' },
      { label: 'Jungfrau Heinz', op: '× 2 = 240' },
      { label: 'Jungfrau Uwe', op: '× 2 = 480' },
      { label: 'Bockrunde', op: '× 2 = 960' },
    ]);
  });

  it('counts a Durchmarsch as all points', () => {
    expect(calcRows(ramsch({ durchmarsch: 0, losers: [1, 2] }), nameAt, 'lossesOnly')).toEqual([
      { label: 'Durchmarsch', op: '120' },
    ]);
  });
});

const me: Me = {
  id: 1,
  username: 'anna',
  displayName: 'Anna',
  email: 'anna@example.org',
  isAdmin: false,
  isEnvAdmin: false,
  isGuest: false,
  mustChangePassword: false,
  hasPassword: true,
  passwordChangedAt: null,
  oidc: { linked: false, email: null },
  lastLoginAt: null,
  handsPlayed: 0,
  locale: 'de',
  createdAt: 0,
};

const hand = (h: Partial<HandView> = {}): HandView => ({
  phase: 'bidding',
  you: 0,
  hand: [],
  handCounts: [10, 10, 10],
  skat: null,
  bidding: { step: 1, bidder: 1, listener: 0, awaiting: 'listener', value: 18 },
  bidLog: [],
  declarer: null,
  bid: 0,
  skatTaken: null,
  game: null,
  announcements: NO_ANN,
  kontra: null,
  re: false,
  trick: [],
  lastTrick: null,
  tricksWon: [0, 0, 0],
  toAct: 0,
  legal: [],
  canKontra: false,
  canRe: false,
  ouvert: null,
  result: null,
  reveal: null,
  ...h,
});

const table = (t: Partial<TableView> = {}): TableView => ({
  id: 7,
  name: 'Stammtisch',
  hostId: 1,
  settings: {
    ramsch: true,
    kontra: true,
    bock: true,
    bockTriggers: { sixtySixty: true, kontraLost: false, value100: false },
    scoringMode: 'lossesOnly',
  },
  bots: null,
  members: [1, 2, 3, 4].map((userId) => ({ userId, name: `P${userId}`, bot: false, online: true, active: true })),
  status: 'playing',
  handNo: 4,
  dealer: 4,
  players: [1, 2, 3],
  hand: hand(),
  bockRemaining: 0,
  currentBock: false,
  scores: [],
  totals: {},
  lastResult: null,
  waitingFor: [],
  redealAt: null,
  inviteCode: 'K7 · PIK · 42',
  archived: null,
  ...t,
});

describe('tableModel', () => {
  it('places the seats around the viewer', () => {
    const model = tableModel(table({ hand: hand({ you: 1 }) }), me);
    expect([model.placeOf(1), model.placeOf(2), model.placeOf(0)]).toEqual(['bottom', 'left', 'right']);
  });

  it('numbers a running hand as the next game and finds who sits out', () => {
    const model = tableModel(table(), me);
    expect(model.gameNo).toBe(5);
    expect(model.sittingOut.map((x) => x.userId)).toEqual([4]);
    expect(model.myTurn).toBe(true);
    expect(model.isHost).toBe(true);
  });

  it('says each seat’s last bid while bidding', () => {
    const model = tableModel(
      table({
        hand: hand({
          bidLog: [
            { seat: 1, action: { type: 'bid', value: 18 } },
            { seat: 0, action: { type: 'hold' } },
            { seat: 1, action: { type: 'pass' } },
          ],
        }),
      }),
      me,
    );
    expect([model.lastSay(0), model.lastSay(1), model.lastSay(2)]).toEqual(['hält 18', 'passt', '']);
    expect(model.passed(1)).toBe(true);
    expect(model.roleOf(2)).toBe('Hinterhand');
  });

  it('names the contract and the roles once a game is declared', () => {
    const h = hand({
      phase: 'playing',
      declarer: 1,
      game: { kind: 'grand' },
      announcements: { ...NO_ANN, hand: true },
      kontra: 0,
      re: true,
    });
    const model = tableModel(table({ hand: h, currentBock: true }), me);
    expect(model.contractLine).toBe('P2 spielt Grand Hand');
    expect(model.badge).toBe('P2 · Grand Hand · Bock');
    expect(model.kontraText).toBe('Kontra · Re');
    expect([model.roleOf(0), model.roleOf(1)]).toEqual(['Gegenspieler', 'Alleinspieler']);
  });

  it('takes the seat limit as capacity, else at least three seats', () => {
    expect(tableModel(table({ settings: { ...table().settings, seats: 5 } }), me).capacity).toBe(5);
    expect(tableModel(table({ members: table().members.slice(0, 2), hand: null }), me).capacity).toBe(3);
  });
});

describe('tableStats', () => {
  it('counts games, Ramsch, Bock triggers and the best solo per player', () => {
    const t = table({
      totals: { 1: -44, 2: 0, 3: 0, 4: 0 },
      scores: [
        { handNo: 1, dealer: 4, players: [1, 2, 3], result: game(), bock: false, deltas: {} },
        {
          handNo: 2,
          dealer: 1,
          players: [2, 3, 4],
          result: game({ declarer: 1, won: false, sixtySixty: true }),
          bock: false,
          deltas: { 3: -44 },
        },
        { handNo: 3, dealer: 2, players: [3, 4, 1], result: ramsch(), bock: true, deltas: { 3: -50 } },
        { handNo: 4, dealer: 3, players: [4, 1, 2], result: { kind: 'passed' }, bock: false, deltas: {} },
      ],
    });
    const s = tableStats(t);
    expect(s).toMatchObject({ games: 3, ramsch: 1, bockRounds: 1 });
    expect(s.players.get(1)).toEqual({ delta: -44, soloPlayed: 1, soloWon: 1, best: 22 });
    expect(s.players.get(3)).toMatchObject({ soloPlayed: 1, soloWon: 0, best: null });
    expect(s.top?.declarerId).toBe(1);
    expect(s.byGame.find((g) => g.key === 'S')?.count).toBe(2);
    expect(s.byGame.find((g) => g.key === 'ramsch')?.count).toBe(1);
  });
});
