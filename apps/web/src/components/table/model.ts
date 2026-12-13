import {
  type GameResult,
  type GameType,
  type HandView,
  type Level,
  type RamschResult,
  type ScoringModeId,
  type Seat,
  JUNGFRAU_FACTOR,
  KONTRA_FACTOR,
  LOST_FACTOR,
  SEATS,
  SEEGER_FABIAN,
  TOTAL_POINTS,
  levelsOf,
  seatAfter,
} from '@skat/engine';
import type { TableView } from '@skat/api';
import { listNames } from '../../lib/i18n.svelte';
import type { Me } from '../../lib/api';
import { m as msg } from '../../paraglide/messages.js';
import { gameName } from '../../lib/deck';
import { scoringDirection } from '../../lib/scoring';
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

/** "Pik Hand mit 2"; Null has no matadors */
export function contractWithMatadors(r: GameResult): string {
  const contract = contractName(r.game, r.announcements);
  return r.game.kind === 'null' ? contract : `${contract} ${matadorText(r.matadors)}`;
}

export interface CalcRow {
  label: string;
  op: string;
}

/** How a hand's value came about, one row per factor that actually happened: "Bockrunde | × 2 = 48". */
export function calcRows(
  r: GameResult | RamschResult,
  nameAt: (seat: number) => string,
  mode: ScoringModeId,
): CalcRow[] {
  const rows: CalcRow[] = [];
  let v: number;
  const times = (label: string, f: number) => rows.push({ label, op: `× ${f} = ${(v *= f)}` });

  if (r.kind === 'ramsch') {
    if (r.durchmarsch !== null) {
      v = TOTAL_POINTS;
      rows.push({ label: 'Durchmarsch', op: String(TOTAL_POINTS) });
    } else {
      v = r.points[r.losers[0]!]!;
      rows.push({ label: listNames(r.losers.map(nameAt)), op: String(v) });
      if (r.jungfrau > 0)
        for (const s of SEATS.filter((s) => r.tricks[s] === 0))
          times(msg.rb_jungfrau({ name: nameAt(s) }), JUNGFRAU_FACTOR);
    }
    if (r.bock > 1) times(msg.table_bock_round(), r.bock);
    // the Punkte row already says who loses how much
    return r.durchmarsch === null && rows.length === 1 ? [] : rows;
  }

  const a = r.announcements;
  if (r.game.kind === 'null') {
    v = r.gameValue;
    rows.push({ label: contractName(r.game, a), op: String(v) });
  } else {
    // the multiplier counted up the way players say it: "mit 2, Spiel 3, Hand 4"
    let level = Math.abs(r.matadors) + 1;
    const levels: string[] = [msg.act_level({ n: level })];
    const ann = msg.rb_announced();
    const label: Record<Level, string> = {
      hand: 'Hand',
      schneider: 'Schneider',
      schneiderAnnounced: `Schneider ${ann}`,
      schwarz: 'Schwarz',
      schwarzAnnounced: `Schwarz ${ann}`,
      ouvert: 'Ouvert',
    };
    for (const l of levelsOf(a, r.schneider, r.schwarz)) levels.push(`${label[l]} ${++level}`);
    v = r.baseValue * r.multiplier;
    rows.push({
      label: `${gameName(r.game, settings.deck)} · ${matadorText(r.matadors)}, ${levels.join(', ')}`,
      op: `${r.baseValue} × ${r.multiplier} = ${v}`,
    });
    if (r.overbid) {
      v = r.gameValue;
      rows.push({
        label: msg.rb_overbid_row({ bid: r.bid }),
        op: `${r.baseValue} × ${r.gameValue / r.baseValue} = ${v}`,
      });
    }
  }
  if (r.kontra !== null) times('Kontra', KONTRA_FACTOR);
  if (r.re) times('Re', KONTRA_FACTOR);
  if (r.bock > 1) times(msg.table_bock_round(), r.bock);
  if (!r.won) times(msg.rb_lost(), LOST_FACTOR);
  if (mode === 'seegerFabian') {
    const bonus = SEEGER_FABIAN.gameBonus;
    rows.push({ label: msg.scoring_seeger_fabian(), op: `+ ${bonus} = ${v + bonus}` });
  }
  return rows;
}

/** Read-only helpers derived from the server's table view; no game logic lives here. */
export function tableModel(t: TableView, me: Me) {
  const h: HandView | null = t.hand;
  const you = h?.you ?? null;
  const seatAt = (offset: number) => seatAfter(you ?? 0, offset);
  const memberIds = t.members.map((m) => m.userId);
  const member = (id: number | undefined) => t.members.find((m) => m.userId === id);
  const nameOf = (id: number | undefined) => member(id)?.name ?? msg.member_former();
  const seatUser = (s: number) => t.players[s];
  const seatName = (s: number) => (seatUser(s) === me.id ? msg.seat_you() : nameOf(seatUser(s)));
  const toneOf = (id: number): Tone => seatTone(memberIds, me.id, id);
  const seatToneOf = (s: number): Tone => toneOf(seatUser(s) ?? -1);
  const placeOf = (s: Seat): Place => {
    if (s === seatAt(0)) return 'bottom';
    return s === seatAt(1) ? 'left' : 'right';
  };
  const myTurn = !!h && you !== null && h.toAct === you && h.phase !== 'done';
  const running = !!h && h.phase !== 'done';
  const lastBid = (s: Seat) =>
    h?.phase === 'bidding' ? h.bidLog.filter((b) => b.seat === s).at(-1)?.action : undefined;
  const lastSay = (s: Seat) => {
    const a = lastBid(s);
    switch (a?.type) {
      case 'pass':
        return msg.bid_passes();
      case 'hold':
        return msg.bid_holds({ value: h!.bidding.value });
      case 'bid':
        return msg.bid_says({ value: a.value });
      default:
        return '';
    }
  };
  // the seat only sets bidding order and the first lead, so after bidding the role is what matters
  const roleOf = (s: Seat) => {
    if (!h || h.phase === 'bidding' || h.declarer === null) return position(s);
    return h.declarer === s ? msg.role_declarer() : msg.role_defender();
  };
  // with four or more members the dealer (and anyone else not dealt in) sits out
  const sittingOut = h ? t.members.filter((x) => x.active && !t.players.includes(x.userId)) : [];
  // the server counts finished hands, so a running hand is the next number
  const gameNo = t.handNo + (running ? 1 : 0);
  // finished tricks, so also the number of the last trick
  const lastTrickNo = h ? h.tricksWon.reduce((x, y) => x + y, 0) : 0;
  const lastTrickLine = h?.lastTrick
    ? msg.table_last_trick_of({ n: lastTrickNo, name: seatName(h.lastTrick.winner) })
    : '';
  let contractLine: string | null = null;
  // the phone's game badge: "Heinz · Pik Hand · Bock"
  let badge: string | null = null;
  if (h?.phase === 'skat' && h.declarer !== null && h.declarer === you) badge = msg.table_you_play_bid({ bid: h.bid });
  if (h?.game && h.declarer !== null) {
    const contract = contractName(h.game, h.announcements);
    badge = [
      h.declarer === you ? msg.contract_you({ contract }) : `${seatName(h.declarer)} · ${contract}`,
      t.currentBock && 'Bock',
    ]
      .filter(Boolean)
      .join(' · ');
    contractLine =
      h.declarer === you
        ? msg.contract_you({ contract })
        : msg.contract_player({ name: seatName(h.declarer), contract });
  }
  let kontraText: string | null = null;
  if (h && h.kontra !== null) kontraText = h.re ? 'Kontra · Re' : 'Kontra';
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
    passed: (s: Seat) => lastBid(s)?.type === 'pass',
    roleOf,
    sittingOut,
    lastTrickLine,
    gameNo,
    contractLine,
    badge,
    kontraText,
    /** how the table's scoring mode counts its points */
    direction: scoringDirection(t.settings.scoringMode),
    capacity: t.settings.seats ?? Math.max(3, t.members.length),
    isHost: t.hostId === me.id,
    myMember: member(me.id),
    offline: (s: Seat) => t.waitingFor.includes(seatUser(s) ?? -1),
  };
}

export type TableModel = ReturnType<typeof tableModel>;
