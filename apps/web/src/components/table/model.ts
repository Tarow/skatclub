import type { GameType, HandView, Seat, TableView } from '@skat/engine';
import type { Me } from '../../lib/api';
import { m as msg } from '../../paraglide/messages.js';
import { gameName } from '../../lib/deck';
import { seatTone, type Tone } from '../../lib/seats';
import { settings } from '../../lib/settings.svelte';

const POSITION = [msg.position_forehand, msg.position_middlehand, msg.position_rearhand];
export const position = (s: number) => POSITION[s]!();
export type Place = 'bottom' | 'left' | 'right';

const PHASE: Record<HandView['phase'], () => string> = {
  bidding: msg.phase_bidding,
  skat: msg.phase_skat,
  declaring: msg.phase_declaring,
  playing: msg.phase_playing,
  done: msg.phase_done,
};
export const phaseLabel = (p: HandView['phase']) => PHASE[p]();

/** "Pik Hand", "Grand Ouvert", in the viewer's deck terminology. */
export function contractName(g: GameType, a: HandView['announcements']): string {
  const extra = [a.hand && 'Hand', a.ouvert ? 'Ouvert' : a.schwarz ? 'Schwarz' : a.schneider && 'Schneider'].filter(
    Boolean,
  );
  return [gameName(g, settings.deck), ...extra].join(' ');
}

/** "mit 2", "ohne 3": matadors as players say them */
export const matadorText = (matadors: number) =>
  matadors > 0 ? msg.matadors_with({ n: matadors }) : msg.matadors_without({ n: Math.abs(matadors) });

/** Read-only helpers derived from the server's table view; no game logic lives here. */
export function tableModel(t: TableView, me: Me) {
  const h: HandView | null = t.hand;
  const you = h?.you ?? null;
  const base = (you ?? 0) as Seat;
  const seatAt = (offset: number) => ((base + offset) % 3) as Seat;
  const memberIds = t.members.map((m) => m.userId);
  const member = (id: number | undefined) => t.members.find((m) => m.userId === id);
  const nameOf = (id: number | undefined) => member(id)?.name ?? msg.member_former();
  const seatUser = (s: number) => t.players[s];
  const seatName = (s: number) => (seatUser(s) === me.id ? msg.seat_you() : nameOf(seatUser(s)));
  const toneOf = (id: number): Tone => seatTone(memberIds, me.id, id);
  const seatToneOf = (s: number): Tone => toneOf(seatUser(s) ?? -1);
  const placeOf = (s: Seat): Place => (s === seatAt(0) ? 'bottom' : s === seatAt(1) ? 'left' : 'right');
  const myTurn = !!h && you !== null && h.toAct === you && h.phase !== 'done';
  const running = !!h && h.phase !== 'done';
  const lastSay = (s: Seat) => {
    if (h?.phase !== 'bidding') return '';
    const a = h.bidLog.filter((b) => b.seat === s).at(-1)?.action;
    if (!a) return '';
    return a.type === 'pass'
      ? msg.bid_passes()
      : a.type === 'hold'
        ? msg.bid_holds({ value: h.bidding.value })
        : a.type === 'bid'
          ? msg.bid_says({ value: a.value })
          : '';
  };
  // the seat only sets bidding order and the first lead, so after bidding the role is what matters
  const roleOf = (s: Seat) =>
    !h || h.phase === 'bidding' || h.declarer === null
      ? position(s)
      : h.declarer === s
        ? msg.role_declarer()
        : msg.role_defender();
  // with four or more members the dealer (and anyone else not dealt in) sits out
  const sittingOut = h ? t.members.filter((x) => x.active && !t.players.includes(x.userId)) : [];
  // the server counts finished hands, so a running hand is the next number
  const gameNo = t.handNo + (h && h.phase !== 'done' ? 1 : 0);
  // finished tricks, so also the number of the last trick
  const lastTrickNo = h ? h.tricksWon.reduce((x, y) => x + y, 0) : 0;
  const contract = h?.game && h.declarer !== null ? contractName(h.game, h.announcements) : null;
  const contractLine =
    contract && h?.declarer !== null && h
      ? h.declarer === you
        ? msg.contract_you({ contract })
        : msg.contract_player({ name: seatName(h.declarer), contract })
      : null;
  return {
    t,
    h,
    me,
    you,
    seatAt,
    nameOf,
    seatUser,
    seatName,
    toneOf,
    seatToneOf,
    placeOf,
    myTurn,
    running,
    lastSay,
    roleOf,
    sittingOut,
    lastTrickNo,
    gameNo,
    contractLine,
    isHost: t.hostId === me.id,
    myMember: member(me.id),
    offline: (s: Seat) => t.waitingFor.includes(seatUser(s) ?? -1),
  };
}

export type TableModel = ReturnType<typeof tableModel>;
