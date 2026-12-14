import { describe, expect, it } from 'vitest';
import { toAct } from '../src/hand.ts';
import { fromSeed } from './support/scenario.ts';

describe('bidding (Reizen)', () => {
  it('middlehand bids to forehand first', () => {
    const s = fromSeed(7);
    expect(s.state.phase).toBe('bidding');
    expect(toAct(s.state)).toBe(1);
    s.bid('middlehand', 18);
    expect(toAct(s.state)).toBe(0);
  });

  it('rearhand then bids to the winner of the first round', () => {
    const s = fromSeed(7).bid('middlehand', 18).hold('forehand').bid('middlehand', 20).pass('forehand');
    expect(toAct(s.state)).toBe(2);
    s.expectRejected('rearhand', { type: 'bid', value: 20 }, 'invalid_bid');
    s.bid('rearhand', 22).pass('middlehand');
    expect(s.state).toMatchObject({ declarer: 2, bid: 22, phase: 'skat' });
  });

  it('forehand keeps the game by holding until the others pass', () => {
    const s = fromSeed(7)
      .bid('middlehand', 18)
      .hold('forehand')
      .pass('middlehand')
      .bid('rearhand', 20)
      .hold('forehand');
    s.pass('rearhand');
    expect(s.state).toMatchObject({ declarer: 0, bid: 20 });
  });

  it('middlehand keeps the game when rearhand passes', () => {
    const s = fromSeed(3).bid('middlehand', 18).pass('forehand').pass('rearhand');
    expect(s.state).toMatchObject({ declarer: 1, bid: 18 });
  });

  it('rearhand can win after middlehand passes without bidding', () => {
    const s = fromSeed(3).pass('middlehand').bid('rearhand', 18).hold('forehand').bid('rearhand', 20).pass('forehand');
    expect(s.state).toMatchObject({ declarer: 2, bid: 20 });
  });

  it('when both others pass without a bid, forehand may play at 18', () => {
    const s = fromSeed(7).pass('middlehand').pass('rearhand');
    expect(toAct(s.state)).toBe(0);
    s.bid('forehand', 18);
    expect(s.state).toMatchObject({ declarer: 0, bid: 18, phase: 'skat' });
  });

  it('only accepts values from the bid ladder, each higher than the last', () => {
    fromSeed(7).expectRejected('middlehand', { type: 'bid', value: 19 }, 'invalid_bid');
    fromSeed(7).expectRejected('middlehand', { type: 'bid', value: 17 }, 'invalid_bid');
    fromSeed(7)
      .bid('middlehand', 20)
      .hold('forehand')
      .expectRejected('middlehand', { type: 'bid', value: 20 }, 'invalid_bid')
      .expectRejected('middlehand', { type: 'bid', value: 18 }, 'invalid_bid');
  });

  it('the bidder says a value, the listener holds or passes', () => {
    fromSeed(7)
      .expectRejected('middlehand', { type: 'hold' }, 'must_bid_or_pass')
      .bid('middlehand', 18)
      .expectRejected('forehand', { type: 'bid', value: 20 }, 'must_hold_or_pass');
  });

  it('rejects out-of-turn and non-bidding actions', () => {
    fromSeed(7)
      .expectRejected('forehand', { type: 'bid', value: 18 }, 'not_your_turn')
      .expectRejected('middlehand', { type: 'takeSkat' }, 'still_bidding')
      .expectRejected('middlehand', { type: 'play', card: 'CA' }, 'still_bidding');
  });

  it('all pass without Ramsch: the hand is over as eingepasst', () => {
    const s = fromSeed(7).allPass();
    expect(s.state.phase).toBe('done');
    expect(s.result).toEqual({ kind: 'passed' });
    s.expectRejected('middlehand', { type: 'bid', value: 18 }, 'hand_over');
  });

  it('all pass with Ramsch: Ramsch is played, forehand leads', () => {
    const s = fromSeed(7, { ramsch: true }).allPass();
    expect(s.state).toMatchObject({ phase: 'playing', game: { kind: 'ramsch' }, declarer: null });
    expect(toAct(s.state)).toBe(0);
  });
});

describe('Skat and declaration', () => {
  const won = () => fromSeed(5).biddingWonBy('forehand', 18);

  it('the declarer first picks up the Skat or plays Hand', () => {
    won()
      .expectRejected('declarer', { type: 'declare', game: { kind: 'grand' } }, 'take_skat_or_hand')
      .expectRejected('middlehand', { type: 'takeSkat' }, 'not_your_turn');
  });

  it('picking up adds the Skat to the hand; discarding two cards puts them back', () => {
    const s = won();
    const skat = [...s.state.skat];
    s.takeSkat();
    expect(s.state.hands[0]).toHaveLength(12);
    expect(s.state.hands[0]).toEqual(expect.arrayContaining(skat));
    const discard = [s.state.hands[0][0]!, s.state.hands[0][1]!] as const;
    s.declare('grand', { discard: [...discard] });
    expect(s.state.hands[0]).toHaveLength(10);
    expect(s.state.discarded).toEqual([...discard]);
    expect(s.state.phase).toBe('playing');
  });

  it('the discard must be two different cards from the hand', () => {
    const s = won().takeSkat();
    const [a, b] = s.state.hands[0];
    const foreign = s.state.hands[1][0]!;
    for (const discard of [[], [a], [a, a], [a, foreign], [a, b, s.state.hands[0][2]]])
      s.expectRejected(
        'declarer',
        { type: 'declare', game: { kind: 'grand' }, discard: discard as never },
        'discard_two',
      );
  });

  it('a Hand game keeps the Skat untouched and takes no discard', () => {
    const s = won().playHand();
    expect(s.state.announcements.hand).toBe(true);
    s.expectRejected(
      'declarer',
      { type: 'declare', game: { kind: 'grand' }, discard: [s.state.hands[0][0]!, s.state.hands[0][1]!] },
      'no_discard_in_hand',
    );
    s.declare('grand');
    expect(s.state.skat).toHaveLength(2);
    expect(s.state.hands[0]).toHaveLength(10);
  });

  it('only a game can be declared, and not Ramsch', () => {
    won()
      .playHand()
      .expectRejected('declarer', { type: 'pass' }, 'declare_game')
      .expectRejected('declarer', { type: 'declare', game: { kind: 'ramsch' } }, 'invalid_game');
  });

  it('Schneider, Schwarz and Ouvert can only be announced in a Hand game', () => {
    const s = won().takeSkat();
    const discard = s.state.hands[0].slice(0, 2);
    for (const ann of [{ schneider: true }, { schwarz: true }, { ouvert: true }])
      s.expectRejected(
        'declarer',
        { type: 'declare', game: { kind: 'grand' }, discard, ...ann },
        'announcement_hand_only',
      );
  });

  it('Schwarz implies Schneider announced; Ouvert implies both', () => {
    expect(won().playHand().declare('S', { schwarz: true }).state.announcements).toEqual({
      hand: true,
      schneider: true,
      schwarz: true,
      ouvert: false,
    });
    expect(won().playHand().declare('grand', { ouvert: true }).state.announcements).toEqual({
      hand: true,
      schneider: true,
      schwarz: true,
      ouvert: true,
    });
  });

  it('Null ignores Schneider/Schwarz and allows Ouvert without Hand', () => {
    const s = fromSeed(5).biddingWonBy('forehand', 46).takeSkat();
    s.declare('null', { discard: [s.state.hands[0][0]!, s.state.hands[0][1]!], ouvert: true, schwarz: true });
    expect(s.state.announcements).toEqual({ hand: false, schneider: false, schwarz: false, ouvert: true });
  });

  it('Null can only be declared if its value reaches the bid', () => {
    const s = fromSeed(5).biddingWonBy('forehand', 24).takeSkat();
    const discard = s.state.hands[0].slice(0, 2);
    s.expectRejected('declarer', { type: 'declare', game: { kind: 'null' }, discard }, 'null_below_bid');
    s.declare('null', { discard: discard as never, ouvert: true });
    expect(s.state.game).toEqual({ kind: 'null' });
    fromSeed(5).biddingWonBy('forehand', 23).playHand().declare('null');
  });
});
