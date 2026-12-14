import { randomInt } from 'node:crypto';
import {
  type Action,
  type Deal,
  type HandState,
  type TableSettings,
  apply,
  bockFactor,
  bockRemainingAfter,
  bockTriggered,
  deal,
  deltasByUser,
  isSeat,
  handConfigFor,
  handView,
  newHandFromDeal,
  nextDealer,
  PLAYERS,
  RuleError,
  rotation,
  toAct,
} from '@skat/engine';
import {
  type ArchiveReason,
  type BotLevel,
  type ScoreRow,
  type TableSummary,
  type TableView,
  CodedError,
  tableSettings,
} from '@skat/api';
import { type DB, type TableStatus, TABLE_STATUS, query, tx } from '../db/db.ts';
import { insertHand, loadScores } from '../db/hands.ts';
import { nameSql, shownName } from '../db/users.ts';
import { formatInviteCode, normalizeInviteCode } from './inviteCode.ts';

interface Member {
  userId: number;
  name: string;
  seatOrder: number;
  active: boolean;
  bot: boolean;
}

interface CurrentHand {
  state: HandState;
  players: number[];
  sittingOut: number[];
  dealerId: number;
}

export class TableError extends CodedError {}

/** a member now or at any time before, also of an archived table */
export const everMember = (db: DB, tableId: number, userId: number) =>
  !!db.prepare('SELECT 1 FROM table_members WHERE table_id = ? AND user_id = ?').get(tableId, userId);

/** Where each hand's cards come from: a fresh random seed in production, scripted deals in E2E runs. */
export type DealSource = (table: { id: number; name: string; handNo: number }) => { deal: Deal; seed: number };

export const randomDeals: DealSource = () => {
  const seed = randomInt(2 ** 31);
  return { deal: deal(seed), seed };
};

export interface TableRow {
  id: number;
  name: string;
  host_id: number;
  settings_json: string;
  status: TableStatus;
  dealer_id: number | null;
  hand_no: number;
  bock_remaining: number;
  invite_code: string;
  archived_at: number | null;
  archive_reason: ArchiveReason | null;
  bot_level: BotLevel | null;
}

export class Table {
  id: number;
  name: string;
  inviteCode: string;
  hostId: number;
  settings: TableSettings;
  members: Member[] = [];
  dealerId: number | null;
  handNo: number;
  bockRemaining: number;
  current: CurrentHand | null = null;
  scores: ScoreRow[] = [];
  archivedAt: number | null;
  archiveReason: ArchiveReason | null;
  /** a training table: its owner against two bots of this level; private, and deleted once closed */
  bots: BotLevel | null;
  /** set by the server; members without a connection are skipped when dealing. Bots are always online. */
  isOnline: (userId: number) => boolean = () => true;
  redealAt: number | null = null;
  /** since when no member has been connected; null while one is */
  idleSince: number | null = null;
  private previousDealer: number | null = null;

  constructor(
    private db: DB,
    row: TableRow,
    private nextDeal: DealSource = randomDeals,
  ) {
    this.id = row.id;
    this.name = row.name;
    this.hostId = row.host_id;
    this.settings = tableSettings.parse(JSON.parse(row.settings_json));
    this.dealerId = row.dealer_id;
    this.handNo = row.hand_no;
    this.bockRemaining = row.bock_remaining;
    this.inviteCode = row.invite_code;
    this.archivedAt = row.archived_at;
    this.archiveReason = row.archive_reason;
    this.bots = row.bot_level;
    this.members = query<{ user_id: number; username: string; seat_order: number; active: number; is_bot: number }>(
      db,
      `SELECT m.user_id, ${nameSql('u')} AS username, m.seat_order, m.active, u.is_bot
         FROM table_members m JOIN users u ON u.id = m.user_id
         WHERE m.table_id = ? AND m.left_at IS NULL ORDER BY m.seat_order`,
    )
      .all(this.id)
      .map((r) => ({
        userId: r.user_id,
        name: r.username,
        seatOrder: r.seat_order,
        active: !!r.active,
        bot: !!r.is_bot,
      }));
    this.scores = loadScores(db, this.id);
  }

  nameOf(userId: number): string {
    return this.members.find((m) => m.userId === userId)?.name ?? shownName(this.db, userId) ?? '?';
  }

  isMember(userId: number) {
    return this.members.some((m) => m.userId === userId);
  }

  isBot(userId: number) {
    return this.members.some((m) => m.userId === userId && m.bot);
  }

  private online(userId: number) {
    return this.isBot(userId) || this.isOnline(userId);
  }

  admits(code: string) {
    return !this.archived && normalizeInviteCode(code) === this.inviteCode;
  }

  get archived() {
    return this.archivedAt !== null;
  }

  get handInProgress() {
    return this.current !== null && this.current.state.phase !== 'done';
  }

  /** a full table can still be watched: the viewer just does not become a member */
  get full() {
    return this.settings.seats !== undefined && this.members.length >= this.settings.seats;
  }

  join(userId: number, name: string, bot = false) {
    if (this.isMember(userId) || this.full) return;
    const seatOrder = Math.max(0, ...this.members.map((m) => m.seatOrder)) + 1;
    this.db
      .prepare(
        `INSERT INTO table_members (table_id, user_id, seat_order, active, joined_at) VALUES (?, ?, ?, 1, ?)
         ON CONFLICT(table_id, user_id) DO UPDATE SET seat_order = excluded.seat_order, active = 1, left_at = NULL, joined_at = excluded.joined_at`,
      )
      .run(this.id, userId, seatOrder, Date.now());
    this.members.push({ userId, name, seatOrder, active: true, bot });
  }

  /** returns true when the last member left and the table got archived */
  leave(userId: number): boolean {
    if (!this.isMember(userId)) return false;
    // a training table has no one to keep waiting: leaving closes it, also mid-hand
    if (this.bots) {
      this.archive('manual');
      return true;
    }
    if (this.handInProgress && this.current!.players.includes(userId)) throw new TableError('leave_while_playing');
    this.db
      .prepare('UPDATE table_members SET left_at = ? WHERE table_id = ? AND user_id = ?')
      .run(Date.now(), this.id, userId);
    this.members = this.members.filter((m) => m.userId !== userId);
    if (this.hostId === userId && this.members[0]) {
      this.hostId = this.members[0].userId;
      this.db.prepare('UPDATE tables SET host_id = ? WHERE id = ?').run(this.hostId, this.id);
    }
    if (this.members.length) return false;
    this.archive('auto');
    return true;
  }

  /** Makes the table read-only. An unfinished hand is dropped: only completed games are on the score sheet. */
  archive(reason: ArchiveReason) {
    if (this.archived) return;
    this.current = null;
    this.redealAt = null;
    this.idleSince = null;
    this.archivedAt = Date.now();
    this.archiveReason = reason;
    if (this.bots) return this.delete();
    this.db
      .prepare('UPDATE tables SET status = ?, archived_at = ?, archive_reason = ? WHERE id = ?')
      .run(TABLE_STATUS.archived, this.archivedAt, reason, this.id);
  }

  /** training tables leave no trace: no archive, no stats */
  private delete() {
    tx(this.db, () => {
      for (const sql of [
        'DELETE FROM hand_players WHERE hand_id IN (SELECT id FROM hands WHERE table_id = ?)',
        'DELETE FROM hands WHERE table_id = ?',
        'DELETE FROM table_members WHERE table_id = ?',
        'DELETE FROM tables WHERE id = ?',
      ])
        this.db.prepare(sql).run(this.id);
    });
  }

  /** "Tisch abschließen": only between games */
  close(userId: number) {
    if (userId !== this.hostId) throw new TableError('host_only_archive');
    if (this.handInProgress) throw new TableError('game_running');
    this.archive('manual');
  }

  /** Starts the idle clock once no member is connected and stops it when one is; spectators and bots do not count. */
  updateIdle(): number | null {
    if (this.archived || this.members.some((m) => !m.bot && this.isOnline(m.userId))) this.idleSince = null;
    else this.idleSince ??= Date.now();
    return this.idleSince;
  }

  setActive(userId: number, active: boolean) {
    const m = this.members.find((x) => x.userId === userId);
    if (!m) throw new TableError('not_member');
    m.active = active;
    this.db
      .prepare('UPDATE table_members SET active = ? WHERE table_id = ? AND user_id = ?')
      .run(active ? 1 : 0, this.id, userId);
  }

  /** members who take part in the next deal: active and connected */
  available() {
    return this.members.filter((m) => m.active && this.online(m.userId));
  }

  offlinePlayers(): number[] {
    if (!this.handInProgress) return [];
    return this.current!.players.filter((p) => !this.online(p));
  }

  /** Starts or clears the reconnect deadline for offline players of the running hand. */
  updateRedeal(graceMs: number): number | null {
    if (!this.offlinePlayers().length || this.available().length < PLAYERS) this.redealAt = null;
    else this.redealAt ??= Date.now() + graceMs;
    return this.redealAt;
  }

  /** Cancels the running hand and deals again among connected members once the deadline passed. */
  redealIfDue(): number[] | null {
    if (this.redealAt === null || Date.now() < this.redealAt) return null;
    this.redealAt = null;
    const offline = this.offlinePlayers();
    if (!offline.length || this.available().length < PLAYERS) return null;
    this.dealerId = this.previousDealer;
    this.deal();
    return offline;
  }

  start(userId: number) {
    if (userId !== this.hostId) throw new TableError('host_only_start');
    if (this.current) throw new TableError('game_running');
    this.deal();
  }

  nextHand(userId: number) {
    if (!this.isMember(userId)) throw new TableError('not_member');
    if (!this.current || this.current.state.phase !== 'done') throw new TableError('game_not_done');
    this.deal();
  }

  /** Host can throw away the running hand (e.g. a player vanished); it is re-dealt by the same dealer. */
  abort(userId: number) {
    if (userId !== this.hostId) throw new TableError('host_only_abort');
    if (!this.handInProgress) throw new TableError('no_game_running');
    this.dealerId = this.previousDealer;
    this.deal();
  }

  /** also for a dealer who has left the table since */
  private seatOrderOf(userId: number): number {
    return (
      this.members.find((m) => m.userId === userId)?.seatOrder ??
      query<{ seat_order: number }>(
        this.db,
        'SELECT seat_order FROM table_members WHERE table_id = ? AND user_id = ?',
      ).get(this.id, userId)?.seat_order ??
      0
    );
  }

  private deal() {
    const active = this.available();
    if (active.length < PLAYERS) throw new TableError('need_three_players');
    this.redealAt = null;
    this.previousDealer = this.dealerId;
    const dealerIdx = nextDealer(
      active.map((m) => m.seatOrder),
      this.dealerId === null ? null : this.seatOrderOf(this.dealerId),
    );
    const { players, sittingOut } = rotation(active.length, dealerIdx);
    this.dealerId = active[dealerIdx]!.userId;
    const bock = bockFactor(this.settings, this.bockRemaining);
    const dealt = this.nextDeal({ id: this.id, name: this.name, handNo: this.handNo + 1 });
    this.current = {
      state: newHandFromDeal(dealt.deal, handConfigFor(this.settings, bock), Date.now(), dealt.seed),
      players: players.map((i) => active[i]!.userId),
      sittingOut: sittingOut.map((i) => active[i]!.userId),
      dealerId: this.dealerId,
    };
    this.db.prepare('UPDATE tables SET dealer_id = ? WHERE id = ?').run(this.dealerId, this.id);
  }

  act(userId: number, action: Action) {
    const cur = this.current;
    if (!cur) throw new TableError('no_game_running');
    const seat = cur.players.indexOf(userId);
    if (!isSeat(seat)) throw new TableError('not_playing_this_round');
    try {
      cur.state = apply(cur.state, seat, action);
    } catch (e) {
      if (e instanceof RuleError) throw new TableError(e.code);
      throw e;
    }
    if (cur.state.phase === 'done') this.finishHand();
  }

  private finishHand() {
    const cur = this.current!;
    const s = cur.state;
    const r = s.result!;
    const deltas = deltasByUser(this.settings.scoringMode, r, cur.players, cur.sittingOut);
    const triggered = bockTriggered(r, this.settings);
    this.bockRemaining = bockRemainingAfter(this.bockRemaining, triggered, cur.players.length + cur.sittingOut.length);
    this.handNo++;

    tx(this.db, () => {
      insertHand(this.db, {
        tableId: this.id,
        handNo: this.handNo,
        state: s,
        players: cur.players,
        sittingOut: cur.sittingOut,
        dealerId: cur.dealerId,
        deltas,
        bockTriggered: triggered,
        scoringMode: this.settings.scoringMode,
      });
      this.db
        .prepare('UPDATE tables SET hand_no = ?, bock_remaining = ?, dealer_id = ? WHERE id = ?')
        .run(this.handNo, this.bockRemaining, cur.dealerId, this.id);
    });

    this.scores.push({
      handNo: this.handNo,
      dealer: cur.dealerId,
      players: cur.players,
      bock: s.config.bock > 1,
      result: r,
      deltas,
    });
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
    const hv = cur ? handView(cur.state, isSeat(seat) ? seat : null) : null;
    const done = cur?.state.phase === 'done';
    const isOnline = (uid: number) => online.has(uid) || this.isBot(uid);
    const paused = !!cur && !done && cur.players.some((p) => !isOnline(p));
    return {
      id: this.id,
      name: this.name,
      hostId: this.hostId,
      settings: this.settings,
      bots: this.bots,
      members: this.members.map((m) => ({
        userId: m.userId,
        name: m.name,
        bot: m.bot,
        online: isOnline(m.userId),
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
      inviteCode: formatInviteCode(this.inviteCode),
      archived: this.archivedAt === null ? null : { at: this.archivedAt, reason: this.archiveReason ?? 'auto' },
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
      seats: this.members.map((m) => ({ userId: m.userId, name: m.name, bot: m.bot })),
      bots: this.bots,
      status: this.current ? 'playing' : 'waiting',
      settings: this.settings,
      handNo: this.handInProgress ? this.handNo + 1 : this.handNo,
      turnUserId: seat === null ? null : (this.current!.players[seat] ?? null),
    };
  }
}
