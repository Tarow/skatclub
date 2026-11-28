import type { HandView, Seat, TableView } from '@skat/engine';
import type { Me } from '../../lib/api';

export const POSITION = ['Vorhand', 'Mittelhand', 'Hinterhand'] as const;
export type Place = 'bottom' | 'left' | 'right';

/** Read-only helpers derived from the server's table view; no game logic lives here. */
export function tableModel(t: TableView, me: Me) {
  const h: HandView | null = t.hand;
  const you = h?.you ?? null;
  const base = (you ?? 0) as Seat;
  const seatAt = (offset: number) => ((base + offset) % 3) as Seat;
  const member = (id: number | undefined) => t.members.find((m) => m.userId === id);
  const nameOf = (id: number | undefined) => member(id)?.name ?? 'Ehemalig';
  const seatUser = (s: number) => t.players[s];
  const seatName = (s: number) => (seatUser(s) === me.id ? 'Du' : nameOf(seatUser(s)));
  const placeOf = (s: Seat): Place => (s === seatAt(0) ? 'bottom' : s === seatAt(1) ? 'left' : 'right');
  const myTurn = !!h && you !== null && h.toAct === you && h.phase !== 'done';
  const lastSay = (s: Seat) => {
    if (h?.phase !== 'bidding') return '';
    const a = h.bidLog.filter((b) => b.seat === s).at(-1)?.action;
    if (!a) return '';
    return a.type === 'pass' ? 'Passe' : a.type === 'hold' ? 'Ja' : a.type === 'bid' ? String(a.value) : '';
  };
  return {
    t,
    h,
    me,
    you,
    seatAt,
    member,
    nameOf,
    seatUser,
    seatName,
    placeOf,
    myTurn,
    lastSay,
    isHost: t.hostId === me.id,
    myMember: member(me.id),
    offline: (s: Seat) => t.waitingFor.includes(seatUser(s) ?? -1),
  };
}

export type TableModel = ReturnType<typeof tableModel>;
