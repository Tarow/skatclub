import type { HandRole, ScoreRow } from '@skat/api';
import { type HandResult, type HandState, type ScoringModeId, PLAYERS, gameKey } from '@skat/engine';
import { type DB, query } from './db.ts';

/** A finished hand with everything the analysis tables store about it. */
export interface FinishedHand {
  tableId: number;
  handNo: number;
  state: HandState;
  /** user ids in seat order */
  players: number[];
  sittingOut: number[];
  dealerId: number;
  deltas: Record<number, number>;
  bockTriggered: boolean;
  scoringMode: ScoringModeId;
}

/** Writes the hand and one row per member; run it inside the caller's transaction. */
export function insertHand(db: DB, h: FinishedHand) {
  const s = h.state;
  const r = s.result!;
  const g = r.kind === 'game' ? r : null;
  const game = s.game ? gameKey(s.game) : null;
  const roleOf = (seat: number): HandRole => {
    if (r.kind !== 'game') return r.kind;
    return seat === r.declarer ? 'declarer' : 'defender';
  };
  const seatPoints = Array<number>(PLAYERS).fill(0);
  const seatTricks = Array<number>(PLAYERS).fill(0);
  for (const t of s.tricks) {
    seatPoints[t.winner]! += t.points;
    seatTricks[t.winner]!++;
  }
  if (g) seatPoints[g.declarer] = g.declarerPoints;
  if (r.kind === 'ramsch') r.points.forEach((p, i) => (seatPoints[i] = p));

  const res = db
    .prepare(
      `INSERT INTO hands (table_id, hand_no, seed, dealer_id, vh_id, mh_id, hh_id, kind, game, declarer_id, bid,
          hand_game, schneider_announced, schwarz_announced, ouvert, matadors, won, declarer_points, schneider, schwarz,
          overbid, game_value, final_value, kontra_id, re, bock, sixty_sixty, bock_triggered, scoring_mode,
          started_at, ended_at, result_json, record_json)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      h.tableId,
      h.handNo,
      s.seed,
      h.dealerId,
      h.players[0]!,
      h.players[1]!,
      h.players[2]!,
      r.kind,
      game,
      g ? h.players[g.declarer]! : null,
      g ? g.bid : null,
      g ? +g.announcements.hand : null,
      g ? +g.announcements.schneider : null,
      g ? +g.announcements.schwarz : null,
      g ? +g.announcements.ouvert : null,
      g ? g.matadors : null,
      g ? +g.won : null,
      g ? g.declarerPoints : null,
      g ? +g.schneider : null,
      g ? +g.schwarz : null,
      g ? +g.overbid : null,
      g ? g.gameValue : null,
      g ? g.finalValue : null,
      g && g.kontra !== null ? h.players[g.kontra]! : null,
      g ? +g.re : null,
      s.config.bock,
      g ? +g.sixtySixty : null,
      +h.bockTriggered,
      h.scoringMode,
      s.startedAt,
      s.endedAt ?? Date.now(),
      JSON.stringify(r),
      JSON.stringify({ ...s, players: h.players, sittingOut: h.sittingOut, dealerId: h.dealerId }),
    );
  const handId = Number(res.lastInsertRowid);
  const ins = db.prepare(
    'INSERT INTO hand_players (hand_id, user_id, seat, role, card_points, tricks, delta) VALUES (?,?,?,?,?,?,?)',
  );
  h.players.forEach((uid, seat) =>
    ins.run(handId, uid, seat, roleOf(seat), seatPoints[seat]!, seatTricks[seat]!, h.deltas[uid] ?? 0),
  );
  const out: HandRole = 'out';
  for (const uid of h.sittingOut) ins.run(handId, uid, null, out, null, null, h.deltas[uid] ?? 0);
}

export function loadScores(db: DB, tableId: number): ScoreRow[] {
  const scores: ScoreRow[] = [];
  const hands = query<{
    id: number;
    hand_no: number;
    dealer_id: number;
    vh_id: number;
    mh_id: number;
    hh_id: number;
    bock: number;
    result_json: string;
  }>(
    db,
    `SELECT id, hand_no, dealer_id, vh_id, mh_id, hh_id, bock, result_json FROM hands WHERE table_id = ? ORDER BY hand_no`,
  ).all(tableId);
  const deltaStmt = query<{ user_id: number; delta: number }>(
    db,
    'SELECT user_id, delta FROM hand_players WHERE hand_id = ? AND delta != 0',
  );
  for (const h of hands) {
    const players = [h.vh_id, h.mh_id, h.hh_id];
    const deltas: Record<number, number> = {};
    for (const d of deltaStmt.all(h.id)) deltas[d.user_id] = d.delta;
    // written by insertHand from the engine's own result
    const result: HandResult = JSON.parse(h.result_json);
    scores.push({
      handNo: h.hand_no,
      dealer: h.dealer_id,
      players,
      bock: h.bock > 1,
      result,
      deltas,
    });
  }
  return scores;
}
