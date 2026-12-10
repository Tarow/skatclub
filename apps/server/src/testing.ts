import type { FastifyInstance } from 'fastify';

/** name=value pairs of all cookies a response sets, for the next request */
export const cookiesOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0]!)
    .filter((c) => !c.endsWith('='));

/** the session cookie a response sets, or '' */
export const sessionCookie = (res: Response) => cookiesOf(res).find((c) => c.startsWith('skat.session_token=')) ?? '';

/** listens on a free local port and returns its "127.0.0.1:port" */
export async function listenLocal(app: FastifyInstance): Promise<string> {
  await app.listen({ port: 0, host: '127.0.0.1' });
  const addr = app.server.address();
  if (addr === null || typeof addr === 'string') throw new Error('expected a TCP address');
  return `127.0.0.1:${addr.port}`;
}
