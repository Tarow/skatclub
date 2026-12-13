import type { Direction } from './scoring';

export interface ChartTable {
  id: number;
  name: string;
  lastAt: number;
  /** my final total there, booked so that higher is better in every scoring mode */
  delta: number;
}

export interface ChartSeries {
  key: string;
  name: string;
  direction: Direction;
  color: string;
  tables: ChartTable[];
}

export interface ChartSize {
  width: number;
  height: number;
  /** gutters for the tick labels and the line labels */
  left: number;
  right: number;
  /** months between x ticks */
  tickMonths: 3 | 6;
  /** smallest distance between two line labels */
  labelGap: number;
}

export interface ChartPoint {
  x: number;
  y: number;
  series: ChartSeries;
  table: ChartTable;
  /** the running total after this table */
  total: number;
}

export interface ChartLine {
  series: ChartSeries;
  path: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  total: number;
  /** centre of the label block, after collisions */
  labelY: number;
}

export interface ChartGeometry {
  plot: { x0: number; x1: number; y0: number; y1: number };
  zeroY: number;
  grid: { y: number; value: number }[];
  ticks: { x: number; at: Date }[];
  lines: ChartLine[];
  points: ChartPoint[];
  captions: { up: boolean; down: boolean };
}

const STEPS = [100, 200, 250, 500, 1000, 2000, 5000];
const MAX_GRID = 4;
const PAD = 0.08;
/** room under the plot for the x tick labels */
const AXIS = 26;
const LABEL_TOP = 14;

const monthStart = (t: number) => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), 1);
};

/**
 * Lays out the running total of every scoring mode against time, from the month of the first table to `end`. Each line
 * is the sum of the deltas, so up is better whatever the scoring mode: loss points go below zero, plus points above.
 */
export function chartGeometry(series: ChartSeries[], end: number, size: ChartSize): ChartGeometry {
  const plot = { x0: size.left, x1: size.width - size.right, y0: 0, y1: size.height - AXIS };
  const all = series.flatMap((s) => s.tables);
  const start = monthStart(Math.min(...all.map((t) => t.lastAt))).getTime();
  const right = Math.max(end, ...all.map((t) => t.lastAt));
  const x = (t: number) => plot.x0 + ((t - start) / Math.max(1, right - start)) * (plot.x1 - plot.x0);

  const runs = series.map((s) => {
    let total = 0;
    return s.tables.map((table) => ({ table, total: (total += table.delta) }));
  });
  const values = runs.flat().map((r) => r.total);
  const pad = (Math.max(0, ...values) - Math.min(0, ...values) || STEPS[0]!) * PAD;
  const lo = Math.min(0, ...values) - pad;
  const hi = Math.max(0, ...values) + pad;
  const y = (v: number) => plot.y0 + ((hi - v) / (hi - lo)) * (plot.y1 - plot.y0);

  const multiples = (step: number) => {
    const out: number[] = [];
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) if (v !== 0) out.push(v);
    return out;
  };
  const step = STEPS.find((s) => multiples(s).length <= MAX_GRID) ?? STEPS.at(-1)!;
  const grid = multiples(step).map((value) => ({ value, y: y(value) }));

  const ticks: ChartGeometry['ticks'] = [];
  for (const d = monthStart(start); d.getTime() <= right; d.setMonth(d.getMonth() + 1))
    if (d.getMonth() % size.tickMonths === (size.tickMonths === 3 ? 0 : 3) && d.getTime() >= start)
      ticks.push({ x: x(d.getTime()), at: new Date(d) });
  // a range shorter than the tick spacing still names its month
  if (!ticks.length) ticks.push({ x: plot.x0, at: new Date(start) });

  const points: ChartPoint[] = [];
  const lines = series.map((s, i): ChartLine => {
    const run = runs[i]!;
    const first = x(run[0]!.table.lastAt);
    const coords = run.map((r) => ({ x: x(r.table.lastAt), y: y(r.total) }));
    run.forEach((r, k) => points.push({ ...coords[k]!, series: s, table: r.table, total: r.total }));
    const last = coords.at(-1)!;
    const endPt = { x: plot.x1, y: last.y };
    const path = [{ x: first, y: y(0) }, ...coords, endPt]
      .map((p, k) => `${k ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    return { series: s, path, start: { x: first, y: y(0) }, end: endPt, total: run.at(-1)!.total, labelY: endPt.y };
  });
  spreadLabels(lines, size.labelGap, LABEL_TOP, plot.y1);

  return {
    plot,
    zeroY: y(0),
    grid,
    ticks,
    lines,
    points: points.sort((a, b) => a.x - b.x),
    captions: { up: series.some((s) => s.direction === 'higher'), down: series.some((s) => s.direction === 'lower') },
  };
}

/** pushes label blocks apart to at least `gap`, keeping their order and staying within [top, bottom] */
function spreadLabels(lines: ChartLine[], gap: number, top: number, bottom: number) {
  const sorted = [...lines].sort((a, b) => a.labelY - b.labelY);
  sorted.forEach((l, i) => {
    l.labelY = Math.max(l.labelY, top, i ? sorted[i - 1]!.labelY + gap : -Infinity);
  });
  for (let i = sorted.length - 1; i >= 0; i--) {
    const below = i < sorted.length - 1 ? sorted[i + 1]!.labelY - gap : bottom;
    sorted[i]!.labelY = Math.min(sorted[i]!.labelY, below);
  }
}

/** the point whose x is closest to `px` */
export function nearestPoint(points: ChartPoint[], px: number): ChartPoint | null {
  let best: ChartPoint | null = null;
  for (const p of points) if (!best || Math.abs(p.x - px) < Math.abs(best.x - px)) best = p;
  return best;
}
