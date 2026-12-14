import {
  type Action,
  type Card,
  type Deal,
  type HandState,
  type Seat,
  type TableSettings,
  DEFAULT_SETTINGS,
  apply,
  deal,
  dealFrom,
  fullDeck,
  handConfigFor,
  isSeat,
  legalMoves,
  newHand,
  toAct,
} from '@skat/engine';
import { describe, expect, it } from 'vitest';
import { insertUser } from '../db/users.ts';
import { openDb } from '../db/db.ts';
import type { DealSource, Table } from './table.ts';
import { TableManager } from './tableManager.ts';

// Characterization of the table orchestration (rotation, scoring, Bock, persistence) without HTTP or sockets.

/** Middlehand bids 18 and plays Grand after taking the skat; everyone else passes; cards are the first legal one. */
function botAction(s: HandState, seat: Seat, bidder = true): Action {
  switch (s.phase) {
    case 'bidding':
      return bidder && seat === 1 && s.bidding.value === 0 ? { type: 'bid', value: 18 } : { type: 'pass' };
    case 'skat':
      return { type: 'takeSkat' };
    case 'declaring':
      return { type: 'declare', game: { kind: 'grand' }, discard: s.hands[seat].slice(0, 2) };
    default:
      return { type: 'play', card: legalMoves(s, seat)[0]! };
  }
}

function playHand(t: Table, bidder = true) {
  for (let guard = 0; t.handInProgress && guard < 100; guard++) {
    const s = t.current!.state;
    const seat = toAct(s)!;
    t.act(t.current!.players[seat]!, botAction(s, seat, bidder));
  }
  expect(t.handInProgress).toBe(false);
}

function simulate(seed: number): HandState {
  let s = newHand(seed, handConfigFor({ ...DEFAULT_SETTINGS, ramsch: false }, 1), 0);
  while (s.phase !== 'done') s = apply(s, toAct(s)!, botAction(s, toAct(s)!), 0);
  return s;
}

const firstSeed = (pred: (s: HandState) => boolean) => {
  for (let seed = 1; ; seed++) if (pred(simulate(seed))) return seed;
};

function setup(memberCount: number, settings: Partial<TableSettings> = {}, deals: Deal[] = []) {
  const db = openDb(':memory:');
  const ids = ['anna', 'ben', 'cora', 'dirk', 'emil']
    .slice(0, memberCount)
    .map((n) => insertUser(db, { username: n, displayName: n, email: `${n}@test.local` }));
  let n = 0;
  const source: DealSource = () => {
    const d = deals[n] ?? deal(1000 + n);
    return { deal: d, seed: n++ };
  };
  const manager = new TableManager(db, source);
  const table = manager.create(ids[0]!, 'anna', 'Stammtisch', { ...DEFAULT_SETTINGS, ...settings });
  for (const [i, id] of ids.entries()) if (i > 0) table.join(id, `u${i}`);
  return { db, ids, table, source };
}

describe('table orchestration', () => {
  it('rotates the dealer through all members; with 4 the dealer sits out', () => {
    const { ids, table } = setup(4, { ramsch: false });
    const [a, b, c, d] = ids as [number, number, number, number];
    table.start(a);
    const seen: { dealer: number; players: number[]; out: number[] }[] = [];
    for (let i = 0; i < 5; i++) {
      if (i > 0) table.nextHand(a);
      seen.push({ dealer: table.current!.dealerId, players: table.current!.players, out: table.current!.sittingOut });
      playHand(table, false);
    }
    expect(seen).toEqual([
      { dealer: a, players: [b, c, d], out: [a] },
      { dealer: b, players: [c, d, a], out: [b] },
      { dealer: c, players: [d, a, b], out: [c] },
      { dealer: d, players: [a, b, c], out: [d] },
      { dealer: a, players: [b, c, d], out: [a] },
    ]);
    expect(table.scores.map((r) => r.result.kind)).toEqual(['passed', 'passed', 'passed', 'passed', 'passed']);
    expect(Object.values(table.totals())).toEqual([0, 0, 0, 0]);
  });

  it('books losses on the declarer and keeps totals across hands and a reload', () => {
    const seed = firstSeed((s) => s.result?.kind === 'game' && !s.result.won);
    const { db, ids, table, source } = setup(3, {}, [deal(seed), deal(seed)]);
    table.start(ids[0]!);
    playHand(table);
    const r = table.scores[0]!.result;
    if (r.kind !== 'game') throw new Error('expected a game');
    const declarerId = table.current!.players[r.declarer]!;
    expect(table.scores[0]!.deltas).toEqual({ [declarerId]: -2 * r.finalValue });

    table.nextHand(ids[0]!);
    playHand(table);
    const totals = table.totals();
    expect(Object.values(totals).reduce((x, y) => x + y)).toBe(
      table.scores.flatMap((row) => Object.values(row.deltas)).reduce((x, y) => x + y),
    );

    const reloaded = new TableManager(db, source).open(table.id)!;
    expect(reloaded.totals()).toEqual(totals);
    expect(reloaded.scores).toEqual(table.scores);
    expect(reloaded.handNo).toBe(2);
  });

  it('a 60:60 hand earns one Bockrunde (one hand per member) that doubles the next hands', () => {
    const seed = firstSeed((s) => s.result?.kind === 'game' && s.result.sixtySixty);
    const { ids, table } = setup(3, {}, [deal(seed)]);
    table.start(ids[0]!);
    playHand(table);
    expect(table.bockRemaining).toBe(3);
    const bocks: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      table.nextHand(ids[0]!);
      bocks.push(table.current!.state.config.bock > 1);
      playHand(table, false);
    }
    expect(bocks).toEqual([true, true, true, false]);
    expect(table.bockRemaining).toBe(0);
  });
});

describe('table views', () => {
  /** Cards a seat may know of in a running hand: own hand, the open trick, the last trick, an Ouvert hand. */
  function visibleTo(s: HandState, seat: Seat | null): Set<string> {
    const v = new Set<string>(seat === null ? [] : s.hands[seat]);
    for (const t of [...s.trick, ...(s.tricks.at(-1)?.cards ?? [])]) v.add(t.card);
    if (s.announcements.ouvert && s.phase === 'playing') for (const c of s.hands[s.declarer!]) v.add(c);
    if (seat !== null && seat === s.declarer && s.phase === 'declaring' && s.skatTaken)
      for (const c of s.initial.skat) v.add(c);
    return v;
  }

  function expectNoLeak(t: Table, members: number[]) {
    const s = t.current!.state;
    if (s.phase === 'done') return;
    const secret = [...s.hands.flat(), ...s.skat, ...(s.discarded ?? [])];
    for (const uid of members) {
      const seat = t.current!.players.indexOf(uid);
      const json = JSON.stringify(t.view(uid, new Set(members)));
      const seen = visibleTo(s, isSeat(seat) ? seat : null);
      for (const c of secret)
        if (!seen.has(c)) expect(json, `user ${uid} sees ${c} in ${s.phase}`).not.toContain(`"${c}"`);
    }
  }

  it('never send a member hidden cards, through a whole Null Ouvert and with a member sitting out', () => {
    const low: Card[] = ['C7', 'C8', 'C9', 'S7', 'S8', 'S9', 'H7', 'H8', 'D7', 'D8'];
    const rest = fullDeck().filter((c) => !low.includes(c));
    const scripted = dealFrom([rest.slice(0, 10), low, rest.slice(10, 20)], rest.slice(20, 22));
    const { ids, table } = setup(4, {}, [scripted]);
    table.start(ids[0]!);
    const [vh, mh, hh] = table.current!.players as [number, number, number];
    const steps: [number, Action][] = [
      [mh, { type: 'bid', value: 59 }],
      [vh, { type: 'pass' }],
      [hh, { type: 'pass' }],
      [mh, { type: 'playHand' }],
      [mh, { type: 'declare', game: { kind: 'null' }, ouvert: true }],
    ];
    expectNoLeak(table, ids);
    for (const [uid, a] of steps) {
      table.act(uid, a);
      expectNoLeak(table, ids);
    }
    expect(table.view(vh, new Set(ids)).hand!.ouvert).toEqual([...low]);
    while (table.handInProgress) {
      const s = table.current!.state;
      const seat = toAct(s)!;
      table.act(table.current!.players[seat]!, { type: 'play', card: legalMoves(s, seat)[0]! });
      expectNoLeak(table, ids);
    }
    expect(table.current!.state.result).toMatchObject({ kind: 'game', won: true, gameValue: 59 });
  });
});

describe('stored table settings', () => {
  it('loads tables saved before the optional settings existed', () => {
    const { db, table } = setup(3);
    const { jungfrau: _j, durchmarsch: _d, seats: _s, ...legacy } = DEFAULT_SETTINGS;
    db.prepare('UPDATE tables SET settings_json = ? WHERE id = ?').run(JSON.stringify(legacy), table.id);
    expect(new TableManager(db).tables.get(table.id)?.settings).toEqual(legacy);
  });

  it('refuses a damaged settings row instead of playing with half the rules', () => {
    const { db, table } = setup(3);
    db.prepare('UPDATE tables SET settings_json = ? WHERE id = ?').run('{"ramsch":"yes"}', table.id);
    expect(() => new TableManager(db)).toThrow();
  });
});
