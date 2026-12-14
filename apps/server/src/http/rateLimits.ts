/** Per-address limits of the routes that create rows or check passwords, in @fastify/rate-limit's format. */
export const RATE_LIMITS = {
  createTable: { max: 30, timeWindow: '1 hour' },
  /** keyed by address and account name, so guessing one password does not lock out a club behind one NAT */
  signIn: { max: 10, timeWindow: '15 minutes' },
  signUp: { max: 20, timeWindow: '1 hour' },
  /** every guest is a new users row */
  guestSignIn: { max: 20, timeWindow: '1 hour' },
  /** Better Auth's own limiter (window in seconds); its default of 3 per 10 s is too tight for a club behind one NAT */
  socialSignIn: { window: 60, max: 30 },
} as const;
