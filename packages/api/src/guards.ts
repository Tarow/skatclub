/** a plain JSON object, e.g. a parsed request or provider response whose shape is still unknown */
export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
