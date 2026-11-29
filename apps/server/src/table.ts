import { randomInt } from 'node:crypto';
import {
  type Action,
  type HandResult,
  type HandState,
  type ScoreRow,
  type Seat,
  type TableSettings,
  type TableSummary,
  type TableView,
  apply,
  bockTriggered,
  gameLabel,
  handView,
  newHand,
  RuleError,
  rotation,
  SCORING_MODES,
  toAct,
} from '@skat/engine';
import { nameSql } from './auth.ts';
import { type DB, tx } from './db.ts';

interface Member {
  userId: number;
  name: string;
  seatOrder: number;
  active: boolean;
}

interface CurrentHand {
  state: HandState;
  players: number[];
  sittingOut: number[];
  dealerId: number;
}

export class TableError extends Error {}

interface TableRow {
  id: number;
  name: string;
  host_id: number;
  settings_json: string;
  status: string;
  dealer_id: number | null;
  hand_no: number;
  bock_remaining: number;
}

export class Table {
  id: number;
  name: string;
  hostId: number;
  settings: TableSettings;
  members: Member[] = [];
  dealerId: number | null;
  handNo: number;
  bockRemaining: number;
  current: CurrentHand | null = null;
  scores: ScoreRow[] = [];
  closed = false;
  /** set by the server; members without a connection are skipped when dealing */
  isOnline: (userId: number) => boolean = () => true;
  redealAt: number | null = null;

  constructor(
    private db: DB,
    row: TableRow,
  ) {
    this.id = row.id;
    this.name = row.name;
    this.hostId = row.host_id;
    this.settings = JSON.parse(row.settings_json);
    this.dealerId = row.dealer_id;
    this.handNo = row.hand_no;
    this.bockRemaining = row.bock_remaining;
    this.members = (
      db
        .prepare(
          `SELECT m.user_id, ${nameSql('u')} AS username, m.seat_order, m.active FROM table_members m JOIN users u ON u.id = m.user_id
           WHERE m.table_id = ? AND m.left_at IS NULL ORDER BY m.seat_order`,
        )
        .all(this.id) as { user_id: number; username: string; seat_order: number; active: number }[]
    ).map((r) => ({ userId: r.user_id, name: r.username, seatOrder: r.seat_order, active: !!r.active }));
    this.loadScores();
  }

  private loadScores() {
    const hands = this.db
      .prepare(
        `SELECT id, hand_no, dealer_id, vh_id, mh_id, hh_id, bock, result_json FROM hands WHERE table_id = ? ORDER BY hand_no`,
      )
      .all(this.id) as {
      id: number;
      hand_no: number;
      dealer_id: number;
      vh_id: number;
      mh_id: number;
      hh_id: number;
      bock: number;
      result_json: string;
    }[];
    const deltaStmt = this.db.prepare('SELECT user_id, delta FROM hand_players WHERE hand_id = ? AND delta != 0');
    for (const h of hands) {
      const players = [h.vh_id, h.mh_id, h.hh_id];
      const deltas: Record<number, number> = {};
      for (const d of deltaStmt.all(h.id) as { user_id: number; delta: number }[]) deltas[d.user_id] = d.delta;
      const result = JSON.parse(h.result_json) as HandResult;
      this.scores.push({
        handNo: h.hand_no,
        dealer: h.dealer_id,
        players,
        bock: h.bock > 1,
        summary: this.summarize(result, players),
        result,
        deltas,
      });
    }
  }

  nameOf(userId: number): string {
    return (
      this.members.find((m) => m.userId === userId)?.name ??
      (
        this.db.prepare(`SELECT ${nameSql('u')} AS username FROM users u WHERE u.id = ?`).get(userId) as
          { username: string } | undefined
      )?.username ??
      '?'
    );
  }

  isMember(userId: number) {
    return this.members.some((m) => m.userId === userId);
  }

  get handInProgress() {
    return this.current !== null && this.current.state.phase !== 'done';
  }

  join(userId: number, name: string) {
    if (this.isMember(userId)) return;
    const seatOrder = Math.max(0, ...this.members.map((m) => m.seatOrder)) + 1;
    this.db
      .prepare(
        `INSERT INTO table_members (table_id, user_id, seat_order, active, joined_at) VALUES (?, ?, ?, 1, ?)
         ON CONFLICT(table_id, user_id) DO UPDATE SET seat_order = excluded.seat_order, active = 1, left_at = NULL, joined_at = excluded.joined_at`,
      )
      .run(this.id, userId, seatOrder, Date.now());
    this.members.push({ userId, name, seatOrder, active: true });
  }

  leave(userId: number) {
    if (!this.isMember(userId)) return;
    if (this.handInProgress && this.current!.players.includes(userId))
      throw new TableError('Du spielst gerade – erst nach dem Spiel verlassen');
    this.db
      .prepare('UPDATE table_members SET left_at = ? WHERE table_id = ? AND user_id = ?')
      .run(Date.now(), this.id, userId);
    this.members = this.members.filter((m) => m.userId !== userId);
    if (this.hostId === userId && this.members[0]) {
      this.hostId = this.members[0].userId;
      this.db.prepare('UPDATE tables SET host_id = ? WHERE id = ?').run(this.hostId, this.id);
    }
    if (!this.members.length) {
      this.closed = true;
      this.current = null;
      this.db.prepare(`UPDATE tables SET status = 'closed' WHERE id = ?`).run(this.id);
    }
  }

  setActive(userId: number, active: boolean) {
    const m = this.members.find((x) => x.userId === userId);
    if (!m) throw new TableError('Kein Mitglied');
    m.active = active;
    this.db
      .prepare('UPDATE table_members SET active = ? WHERE table_id = ? AND user_id = ?')
      .run(active ? 1 : 0, this.id, userId);
  }

  /** members who take part in the next deal: active and connected */
  available() {
    return this.members.filter((m) => m.active && this.isOnline(m.userId));
  }

  offlinePlayers(): number[] {
    if (!this.handInProgress) return [];
    return this.current!.players.filter((p) => !this.isOnline(p));
  }

  /** Starts or clears the reconnect deadline for offline players of the running hand. */
  updateRedeal(graceMs: number, now = Date.now()): number | null {
    if (!this.offlinePlayers().length || this.available().length < 3) this.redealAt = null;
    else this.redealAt ??= now + graceMs;
    return this.redealAt;
  }

  /** Cancels the running hand and deals again among connected members once the deadline passed. */
  redealIfDue(now = Date.now()): number[] | null {
    if (this.redealAt === null || now < this.redealAt) return null;
    this.redealAt = null;
    const offline = this.offlinePlayers();
    if (!offline.length || this.available().length < 3) return null;
    this.dealerId = this.previousDealer;
    this.deal();
    return offline;
  }

  start(userId: number) {
    if (userId !== this.hostId) throw new TableError('Nur der Gastgeber kann starten');
    if (this.current) throw new TableError('Spiel läuft bereits');
    this.deal();
  }

  nextHand(userId: number) {
    if (!this.isMember(userId)) throw new TableError('Kein Mitglied');
    if (!this.current || this.current.state.phase !== 'done') throw new TableError('Spiel läuft noch');
    this.deal();
  }

  /** Host can throw away the running hand (e.g. a player vanished); it is re-dealt by the same dealer. */
  abort(userId: number) {
    if (userId !== this.hostId) throw new TableError('Nur der Gastgeber kann abbrechen');
    if (!this.handInProgress) throw new TableError('Kein laufendes Spiel');
    this.dealerId = this.previousDealer;
    this.deal();
  }

  private previousDealer: number | null = null;

  private deal(seed = randomInt(2 ** 31)) {
    const active = this.available();
    if (active.length < 3) throw new TableError('Mindestens 3 anwesende Spieler nötig');
    this.redealAt = null;
    this.previousDealer = this.dealerId;
    let dealerIdx = 0;
    if (this.dealerId !== null) {
      // next active member after the previous dealer in seat order, even if that dealer has left
      const prevOrder =
        this.members.find((m) => m.userId === this.dealerId)?.seatOrder ??
        (
          this.db
            .prepare('SELECT seat_order FROM table_members WHERE table_id = ? AND user_id = ?')
            .get(this.id, this.dealerId) as { seat_order: number } | undefined
        )?.seat_order ??
        0;
      const after = active.findIndex((m) => m.seatOrder > prevOrder);
      dealerIdx = after === -1 ? 0 : after;
    }
    const { players, sittingOut } = rotation(active.length, dealerIdx);
    this.dealerId = active[dealerIdx]!.userId;
    const bock = this.settings.bock && this.bockRemaining > 0 ? 2 : 1;
    this.current = {
      state: newHand(seed, { kontra: this.settings.kontra, ramsch: this.settings.ramsch, bock }),
      players: players.map((i) => active[i]!.userId),
      sittingOut: sittingOut.map((i) => active[i]!.userId),
      dealerId: this.dealerId,
    };
    this.db.prepare('UPDATE tables SET dealer_id = ? WHERE id = ?').run(this.dealerId, this.id);
  }

  act(userId: number, action: Action) {
    const cur = this.current;
    if (!cur) throw new TableError('Kein laufendes Spiel');
    const seat = cur.players.indexOf(userId);
    if (seat < 0) throw new TableError('Du spielst in dieser Runde nicht');
    try {
      cur.state = apply(cur.state, seat as Seat, action);
    } catch (e) {
      if (e instanceof RuleError) throw new TableError(e.message);
      throw e;
    }
    if (cur.state.phase === 'done') this.finishHand();
  }

  private finishHand() {
    const cur = this.current!;
    const s = cur.state;
    const r = s.result!;
    const mode = SCORING_MODES[this.settings.scoringMode];
    const deltas: Record<number, number> = {};
    for (const { seat, delta } of mode.score(r)) {
      const uid = cur.players[seat]!;
      deltas[uid] = (deltas[uid] ?? 0) + delta;
    }
    const triggered = bockTriggered(r, this.settings);
    if (this.bockRemaining > 0) this.bockRemaining--;
    if (triggered) this.bockRemaining += cur.players.length + cur.sittingOut.length;
    this.handNo++;

    const g = r.kind === 'game' ? r : null;
    const game = s.game ? (s.game.kind === 'suit' ? s.game.trump : s.game.kind) : null;
    const seatPoints = [0, 0, 0];
    const seatTricks = [0, 0, 0];
    for (const t of s.tricks) {
      seatPoints[t.winner]! += t.points;
      seatTricks[t.winner]!++;
    }
    if (g) seatPoints[g.declarer] = g.declarerPoints;
    if (r.kind === 'ramsch') r.points.forEach((p, i) => (seatPoints[i] = p));

    tx(this.db, () => {
      const res = this.db
        .prepare(
          `INSERT INTO hands (table_id, hand_no, seed, dealer_id, vh_id, mh_id, hh_id, kind, game, declarer_id, bid,
            hand_game, schneider_announced, schwarz_announced, ouvert, matadors, won, declarer_points, schneider, schwarz,
            overbid, game_value, final_value, kontra_id, re, bock, sixty_sixty, bock_triggered, scoring_mode,
            started_at, ended_at, result_json, record_json)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          this.id,
          this.handNo,
          s.seed,
          cur.dealerId,
          cur.players[0]!,
          cur.players[1]!,
          cur.players[2]!,
          r.kind,
          game,
          g ? cur.players[g.declarer]! : null,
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
          g && g.kontra !== null ? cur.players[g.kontra]! : null,
          g ? +g.re : null,
          s.config.bock,
          g ? +g.sixtySixty : null,
          +triggered,
          this.settings.scoringMode,
          s.startedAt,
          s.endedAt ?? Date.now(),
          JSON.stringify(r),
          JSON.stringify({ ...s, players: cur.players, sittingOut: cur.sittingOut, dealerId: cur.dealerId }),
        );
      const handId = Number(res.lastInsertRowid);
      const ins = this.db.prepare(
        'INSERT INTO hand_players (hand_id, user_id, seat, role, card_points, tricks, delta) VALUES (?,?,?,?,?,?,?)',
      );
      cur.players.forEach((uid, seat) => {
        const role =
          r.kind === 'passed'
            ? 'passed'
            : r.kind === 'ramsch'
              ? 'ramsch'
              : seat === g!.declarer
                ? 'declarer'
                : 'defender';
        ins.run(handId, uid, seat, role, seatPoints[seat]!, seatTricks[seat]!, deltas[uid] ?? 0);
      });
      for (const uid of cur.sittingOut) ins.run(handId, uid, null, 'out', null, null, 0);
      this.db
        .prepare('UPDATE tables SET hand_no = ?, bock_remaining = ?, dealer_id = ? WHERE id = ?')
        .run(this.handNo, this.bockRemaining, cur.dealerId, this.id);
    });

    this.scores.push({
      handNo: this.handNo,
      dealer: cur.dealerId,
      players: cur.players,
      bock: s.config.bock > 1,
      summary: this.summarize(r, cur.players),
      result: r,
      deltas,
    });
  }

  summarize(r: HandResult, players: number[]): string {
    const n = (seat: number) => this.nameOf(players[seat]!);
    if (r.kind === 'passed') return 'Eingepasst';
    if (r.kind === 'ramsch') {
      if (r.durchmarsch !== null) return `Ramsch: Durchmarsch von ${n(r.durchmarsch)}`;
      const jf = r.jungfrau ? ` (Jungfrau${r.jungfrau > 1 ? ' ×' + r.jungfrau : ''})` : '';
      return `Ramsch: ${r.losers.map(n).join(', ')} mit ${r.points[r.losers[0]!]} Augen${jf}`;
    }
    const a = r.announcements;
    const extras = [
      a.hand && 'Hand',
      a.ouvert ? 'Ouvert' : a.schwarz ? 'Schwarz angesagt' : a.schneider && 'Schneider angesagt',
    ].filter(Boolean);
    const label = [gameLabel(r.game), ...extras].join(' ');
    const k = r.re ? ' Re' : r.kontra !== null ? ' Kontra' : '';
    const outcome = r.won ? 'gewonnen' : r.overbid ? 'überreizt' : 'verloren';
    const pts = r.game.kind === 'null' ? '' : ` mit ${r.declarerPoints}`;
    return `${n(r.declarer)}: ${label}${k} ${outcome}${pts} (Wert ${r.finalValue})`;
  }

  totals(): Record<number, number> {
    const t: Record<number, number> = {};
    for (const m of this.members) t[m.userId] = 0;
    for (const row of this.scores) for (const [uid, d] of Object.entries(row.deltas)) t[+uid] = (t[+uid] ?? 0) + d;
    return t;
  }

  view(userId: number, online: Set<number>): TableView {
    const cur = this.current;
    const seat = cur ? cur.players.indexOf(userId) : -1;
    const hv = cur ? handView(cur.state, seat >= 0 ? (seat as Seat) : null) : null;
    const done = cur?.state.phase === 'done';
    const paused = !!cur && !done && cur.players.some((p) => !online.has(p));
    return {
      id: this.id,
      name: this.name,
      hostId: this.hostId,
      settings: this.settings,
      members: this.members.map((m) => ({
        userId: m.userId,
        name: m.name,
        online: online.has(m.userId),
        active: m.active,
      })),
      status: !cur ? 'waiting' : paused ? 'paused' : 'playing',
      handNo: this.handNo,
      dealer: cur?.dealerId ?? null,
      players: cur?.players ?? [],
      hand: hv,
      bockRemaining: this.bockRemaining,
      currentBock: (cur?.state.config.bock ?? 1) > 1,
      scores: this.scores,
      totals: this.totals(),
      lastResult: done ? { result: cur.state.result!, players: cur.players } : null,
      waitingFor: this.offlinePlayers(),
      redealAt: this.redealAt,
    };
  }

  summary(): TableSummary {
    const seat = this.current ? toAct(this.current.state) : null;
    return {
      id: this.id,
      name: this.name,
      hostId: this.hostId,
      hostName: this.nameOf(this.hostId),
      members: this.members.length,
      seats: this.members.map((m) => ({ userId: m.userId, name: m.name })),
      status: this.current ? 'playing' : 'waiting',
      settings: this.settings,
      handNo: this.handInProgress ? this.handNo + 1 : this.handNo,
      turnUserId: seat === null ? null : (this.current!.players[seat] ?? null),
    };
  }
}

export class TableManager {
  tables = new Map<number, Table>();

  constructor(private db: DB) {
    const rows = db.prepare(`SELECT * FROM tables WHERE status = 'open'`).all() as unknown as TableRow[];
    for (const r of rows) this.tables.set(r.id, new Table(db, r));
  }

  create(hostId: number, hostName: string, name: string, settings: TableSettings): Table {
    const t = tx(this.db, () => {
      const res = this.db
        .prepare('INSERT INTO tables (name, host_id, settings_json, scoring_mode, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(name, hostId, JSON.stringify(settings), settings.scoringMode, Date.now());
      const row = this.db.prepare('SELECT * FROM tables WHERE id = ?').get(res.lastInsertRowid) as unknown as TableRow;
      const table = new Table(this.db, row);
      table.join(hostId, hostName);
      return table;
    });
    this.tables.set(t.id, t);
    return t;
  }

  get(id: number) {
    return this.tables.get(id);
  }

  list(): TableSummary[] {
    return [...this.tables.values()].filter((t) => !t.closed).map((t) => t.summary());
  }

  drop(t: Table) {
    this.tables.delete(t.id);
  }

  /** re-reads a user's shown name into loaded tables after a rename or deletion */
  refreshName(userId: number): Table[] {
    const row = this.db.prepare(`SELECT ${nameSql('u')} AS name FROM users u WHERE u.id = ?`).get(userId) as
      { name: string } | undefined;
    if (!row) return [];
    const changed: Table[] = [];
    for (const t of this.tables.values())
      for (const m of t.members)
        if (m.userId === userId && m.name !== row.name) {
          m.name = row.name;
          changed.push(t);
        }
    return changed;
  }
}
