import type { App } from './zod.ts';

const CSP = [
  "default-src 'self'",
  // components set style attributes, e.g. style:--chip={…}
  "style-src 'self' 'unsafe-inline'",
  // the favicon is a data: URI
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'same-origin',
};

export function registerSecurityHeaders(app: App) {
  app.addHook('onRequest', async (_req, reply) => {
    reply.headers(SECURITY_HEADERS);
  });
}
