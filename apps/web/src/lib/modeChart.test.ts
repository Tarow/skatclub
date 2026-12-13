import { describe, expect, it } from 'vitest';
import { type ChartSeries, type ChartSize, chartGeometry, nearestPoint } from './modeChart';
import { scoreText } from './scoring';

const DESK: ChartSize = { width: 872, height: 276, left: 48, right: 120, tickMonths: 3, labelGap: 32 };
const day = (y: number, mo: number, d: number) => new Date(y, mo - 1, d).getTime();
const series = (key: string, direction: ChartSeries['direction'], deltas: [number, number][]): ChartSeries => ({
  key,
  name: key,
  direction,
  color: `var(--${key})`,
  tables: deltas.map(([lastAt, delta], i) => ({ id: i + 1, name: `T${i}`, lastAt, delta })),
});

describe('chartGeometry', () => {
  it('draws loss points below zero and plus points above, so up is always better', () => {
    const loss = series('loss', 'lower', [
      [day(2025, 3, 14), -40],
      [day(2025, 6, 2), -60],
    ]);
    const plus = series('plus', 'higher', [[day(2025, 10, 5), 210]]);
    const g = chartGeometry([loss, plus], day(2026, 12, 12), DESK);
    const [l, p] = g.lines;
    expect(l!.end.y).toBeGreaterThan(g.zeroY);
    expect(p!.end.y).toBeLessThan(g.zeroY);
    expect(l!.start).toEqual({ x: expect.any(Number), y: g.zeroY });
    expect(l!.end.x).toBe(g.plot.x1);
    expect(g.captions).toEqual({ up: true, down: true });
    expect(l!.total).toBe(-100);
    expect(scoreText('lower', l!.total)).toBe('100');
    expect(scoreText('higher', p!.total)).toBe('+210');
  });

  it('puts a plus-point Wertung with a negative total below zero, signed', () => {
    const fake = series('fake', 'higher', [
      [day(2026, 2, 1), 40],
      [day(2026, 3, 1), -120],
    ]);
    const g = chartGeometry([fake], day(2026, 12, 31), DESK);
    expect(g.lines[0]!.end.y).toBeGreaterThan(g.zeroY);
    expect(g.lines[0]!.total).toBe(-80);
    expect(scoreText('higher', -80)).toBe('−80');
    expect(scoreText('higher', 0)).toBe('0');
    expect(g.captions).toEqual({ up: true, down: false });
    // zero stays inside the domain and the grid never counts zero
    expect(g.zeroY).toBeGreaterThan(g.plot.y0);
    expect(g.zeroY).toBeLessThan(g.plot.y1);
    expect(g.grid.every((t) => t.value !== 0)).toBe(true);
  });

  it('keeps colours with their Wertung and picks the smallest grid step with at most four lines', () => {
    const loss = series('loss', 'lower', [[day(2025, 3, 14), -1284]]);
    const plus = series('plus', 'higher', [[day(2026, 10, 1), 620]]);
    const g = chartGeometry([loss, plus], day(2026, 12, 12), DESK);
    expect(g.grid.map((t) => t.value)).toEqual([-1000, -500, 500]);
    expect(g.lines.map((l) => l.series.color)).toEqual(['var(--loss)', 'var(--plus)']);
  });

  it('ticks every quarter on the desktop and every half year on the phone', () => {
    const s = series('loss', 'lower', [[day(2025, 3, 14), -10]]);
    const months = (tickMonths: 3 | 6) =>
      chartGeometry([s], day(2026, 12, 12), { ...DESK, tickMonths }).ticks.map((t) => t.at.getMonth() + 1);
    expect(months(3)).toEqual([4, 7, 10, 1, 4, 7, 10]);
    expect(months(6)).toEqual([4, 10, 4, 10]);
    const short = series('loss', 'lower', [[day(2026, 12, 3), -10]]);
    expect(chartGeometry([short], day(2026, 12, 12), DESK).ticks.map((t) => t.at.getMonth() + 1)).toEqual([12]);
  });

  it('pushes close labels apart and keeps them inside the plot', () => {
    const a = series('a', 'lower', [[day(2026, 1, 1), -100]]);
    const b = series('b', 'lower', [[day(2026, 2, 1), -104]]);
    const g = chartGeometry([a, b], day(2026, 12, 31), DESK);
    const [la, lb] = g.lines.map((l) => l.labelY);
    expect(Math.abs(la! - lb!)).toBeGreaterThanOrEqual(32);
    expect(Math.max(la!, lb!)).toBeLessThanOrEqual(g.plot.y1);
  });

  it('snaps to the nearest table in x', () => {
    const s = series('loss', 'lower', [
      [day(2026, 1, 1), -10],
      [day(2026, 6, 1), -20],
    ]);
    const g = chartGeometry([s], day(2026, 12, 31), DESK);
    expect(nearestPoint(g.points, g.points[1]!.x - 5)?.table.id).toBe(2);
    expect(nearestPoint(g.points, g.plot.x0)?.table.id).toBe(1);
  });
});
