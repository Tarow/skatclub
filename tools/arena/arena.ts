// Duplicate self-play between two bot levels: every deal is played with each level in each seat, so card luck
// cancels out and the difference in Seeger-Fabian points measures playing strength.
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Bot, LEVELS, LEVEL_IDS, type LevelConfig, type LevelId, observe } from '@skat/bot';
import {
  type HandConfig,
  type HandState,
  type Seat,
  DEFAULT_VARIANTS,
  SEATS,
  apply,
  gameKey,
  newHand,
  seegerFabian,
  toAct,
} from '@skat/engine';

interface Options {
  a: string;
  b: string;
  /** the levels with any overrides applied */
  levels: Record<'a' | 'b', LevelConfig>;
  deals: number;
  seed: number;
  ramsch: boolean;
  kontra: boolean;
}

/** Totals for one level; merged across workers. */
interface Tally {
  seatHands: number;
  points: number;
  declared: number;
  won: number;
  games: Record<string, number>;
  kontra: number;
  decisions: number;
  ms: number;
  maxMs: number;
}

interface DealResult {
  /** per-deal mean Seeger-Fabian points per seat-hand: A minus B */
  diff: number;
  tallies: Record<'a' | 'b', Tally>;
}

const emptyTally = (): Tally => ({
  seatHands: 0,
  points: 0,
  declared: 0,
  won: 0,
  games: {},
  kontra: 0,
  decisions: 0,
  ms: 0,
  maxMs: 0,
});

function merge(into: Tally, t: Tally) {
  into.seatHands += t.seatHands;
  into.points += t.points;
  into.declared += t.declared;
  into.won += t.won;
  into.kontra += t.kontra;
  into.decisions += t.decisions;
  into.ms += t.ms;
  into.maxMs = Math.max(into.maxMs, t.maxMs);
  for (const [k, n] of Object.entries(t.games)) into.games[k] = (into.games[k] ?? 0) + n;
}

function config(o: Options): HandConfig {
  return { ...DEFAULT_VARIANTS, kontra: o.kontra, ramsch: o.ramsch, jungfrau: true, durchmarsch: true, bock: 1 };
}

/** Plays one hand; `sides[seat]` says which level sits there. */
function playHand(o: Options, dealSeed: number, sides: ('a' | 'b')[], tallies: DealResult['tallies']): number[] {
  const bots = sides.map((side, seat) => new Bot(o.levels[side], dealSeed * 31 + seat * 7 + (side === 'a' ? 1 : 2)));
  let s: HandState = newHand(dealSeed, config(o), 0);
  const act = (seat: Seat) => {
    const t0 = performance.now();
    const a = bots[seat]!.act(observe(s, seat));
    const ms = performance.now() - t0;
    const t = tallies[sides[seat]!];
    t.decisions++;
    t.ms += ms;
    t.maxMs = Math.max(t.maxMs, ms);
    if (a) {
      if (a.type === 'kontra') t.kontra++;
      s = apply(s, seat, a, 0);
    }
    return a;
  };
  while (s.phase !== 'done') {
    for (const seat of SEATS) if (seat !== toAct(s)) act(seat);
    const seat = toAct(s);
    if (seat === null) break;
    if (!act(seat)) throw new Error(`no action from seat ${seat} in ${s.phase}`);
  }
  const r = s.result!;
  if (r.kind === 'game') {
    const t = tallies[sides[r.declarer]!];
    t.declared++;
    if (r.won) t.won++;
    const k = gameKey(r.game);
    t.games[k] = (t.games[k] ?? 0) + 1;
  }
  const deltas = [0, 0, 0];
  for (const { seat, delta } of seegerFabian.score(r, 3).seats) deltas[seat] = delta;
  return deltas;
}

function playDeal(o: Options, dealSeed: number): DealResult {
  const tallies = { a: emptyTally(), b: emptyTally() };
  const sum = { a: 0, b: 0 };
  for (const lone of ['a', 'b'] as const)
    for (const at of SEATS) {
      const sides = SEATS.map((s) => (s === at ? lone : lone === 'a' ? 'b' : 'a'));
      const deltas = playHand(o, dealSeed, sides, tallies);
      sides.forEach((side, seat) => {
        sum[side] += deltas[seat]!;
        tallies[side].seatHands++;
        tallies[side].points += deltas[seat]!;
      });
    }
  return { diff: (sum.a - sum.b) / tallies.a.seatHands, tallies };
}

function runRange(o: Options, from: number, to: number, progress?: () => void): DealResult[] {
  const out: DealResult[] = [];
  for (let d = from; d < to; d++) {
    out.push(playDeal(o, o.seed + d));
    progress?.();
  }
  return out;
}

function report(o: Options, results: DealResult[], seconds: number) {
  const n = results.length;
  const mean = results.reduce((s, r) => s + r.diff, 0) / n;
  const sd = Math.sqrt(results.reduce((s, r) => s + (r.diff - mean) ** 2, 0) / Math.max(1, n - 1));
  const ci = (1.96 * sd) / Math.sqrt(n);
  const total = { a: emptyTally(), b: emptyTally() };
  for (const r of results) {
    merge(total.a, r.tallies.a);
    merge(total.b, r.tallies.b);
  }
  const pct = (x: number, of: number) => (of ? `${((100 * x) / of).toFixed(0)}%` : '-');
  console.log(`\n${n} deals × 6 seatings, ${seconds.toFixed(0)} s, ramsch ${o.ramsch}, kontra ${o.kontra}`);
  console.log(
    `${o.a} − ${o.b}: ${mean >= 0 ? '+' : ''}${mean.toFixed(2)} Seeger-Fabian points per hand (95% CI ±${ci.toFixed(2)})\n`,
  );
  for (const side of ['a', 'b'] as const) {
    const t = total[side];
    const games = Object.entries(t.games)
      .sort((x, y) => y[1] - x[1])
      .map(([k, c]) => `${k} ${c}`)
      .join(', ');
    console.log(
      `${o[side].padEnd(9)} ${(t.points / t.seatHands).toFixed(2).padStart(7)} pts/hand  ` +
        `declared ${pct(t.declared, t.seatHands)} of seat-hands, won ${pct(t.won, t.declared)}  ` +
        `kontra ${t.kontra}  ${(t.ms / t.decisions).toFixed(1)} ms/decision (max ${t.maxMs.toFixed(0)})`,
    );
    console.log(`${''.padEnd(9)} games: ${games || '-'}`);
  }
}

if (isMainThread) {
  const { values } = parseArgs({
    options: {
      a: { type: 'string', default: 'club' },
      b: { type: 'string', default: 'beginner' },
      deals: { type: 'string', default: '200' },
      seed: { type: 'string', default: '1' },
      workers: { type: 'string', default: String(Math.max(1, availableParallelism() - 1)) },
      'no-ramsch': { type: 'boolean', default: false },
      'no-kontra': { type: 'boolean', default: false },
      /** level overrides as JSON, e.g. --set-a '{"gameWorlds":0}' */
      'set-a': { type: 'string', default: '{}' },
      'set-b': { type: 'string', default: '{}' },
    },
  });
  const level = (x: string): LevelId => {
    if (!(LEVEL_IDS as readonly string[]).includes(x))
      throw new Error(`Unknown level ${x}; one of ${LEVEL_IDS.join(', ')}`);
    return x as LevelId;
  };
  const withSet = (id: string, json: string): LevelConfig => ({ ...LEVELS[level(id)], ...JSON.parse(json) });
  const label = (id: string, json: string) => (json === '{}' ? id : `${id}${json}`);
  const o: Options = {
    a: label(values.a, values['set-a']),
    b: label(values.b, values['set-b']),
    levels: { a: withSet(values.a, values['set-a']), b: withSet(values.b, values['set-b']) },
    deals: Number(values.deals),
    seed: Number(values.seed),
    ramsch: !values['no-ramsch'],
    kontra: !values['no-kontra'],
  };
  const workers = Math.min(Number(values.workers), o.deals);
  const t0 = performance.now();
  let done = 0;
  const tick = () => {
    done++;
    if (process.stderr.isTTY) process.stderr.write(`\r${done}/${o.deals} deals`);
  };
  const chunks = Array.from({ length: workers }, (_, i) => [
    Math.floor((i * o.deals) / workers),
    Math.floor(((i + 1) * o.deals) / workers),
  ]);
  const results = await Promise.all(
    chunks.map(
      ([from, to]) =>
        new Promise<DealResult[]>((resolve, reject) => {
          const w = new Worker(new URL(import.meta.url), { workerData: { o, from, to } });
          w.on('message', (m: 'tick' | DealResult[]) => (m === 'tick' ? tick() : resolve(m)));
          w.on('error', reject);
        }),
    ),
  );
  if (process.stderr.isTTY) process.stderr.write('\n');
  report(o, results.flat(), (performance.now() - t0) / 1000);
} else {
  const { o, from, to } = workerData as { o: Options; from: number; to: number };
  parentPort!.postMessage(runRange(o, from, to, () => parentPort!.postMessage('tick')));
}
