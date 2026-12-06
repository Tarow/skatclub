import type { ClientMessage, ServerMessage, TableView } from '@skat/api';
import WebSocket from 'ws';

export interface Account {
  id: number;
  name: string;
  cookie: string;
  /** false when the account was there from an earlier run */
  created: boolean;
}

const sessionCookie = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0]!)
    .find((c) => c.startsWith('skat.session_token=') && !c.endsWith('=')) ?? '';

export class Server {
  constructor(readonly url: string) {}

  async request<T>(
    path: string,
    init: { cookie?: string; body?: unknown } = {},
  ): Promise<{ status: number; body: T; res: Response }> {
    const res = await fetch(new URL(path, this.url), {
      method: init.body === undefined ? 'GET' : 'POST',
      headers: {
        origin: this.url,
        ...(init.cookie ? { cookie: init.cookie } : {}),
        ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : null) as T, res };
  }

  /** signs in, or signs up on the first run; sign-up is the tighter rate limit, so it is tried second */
  async account(name: string, password: string): Promise<Account> {
    type Auth = { user?: { id: string } };
    const signIn = await this.request<Auth>('/api/auth/sign-in/username', { body: { username: name, password } });
    const r =
      signIn.status === 200
        ? signIn
        : await this.request<Auth>('/api/auth/sign-up/email', {
            body: { username: name, email: `${name.toLowerCase()}@seed.local`, password },
          });
    const cookie = sessionCookie(r.res);
    if (r.status !== 200 || !r.body.user || !cookie)
      throw new Error(`cannot sign in ${name} (${r.status}): ${JSON.stringify(r.body)}`);
    return { id: Number(r.body.user.id), name, cookie, created: r !== signIn };
  }
}

// the server closes a socket that sends more than 100 messages in 10 s; stay well below
const RATE_MAX = 90;
const RATE_WINDOW_MS = 11_000;

/** one player's socket; counts the messages it got so callers can wait for the next update */
export class Client {
  view: TableView | null = null;
  seq = 0;
  errors: string[] = [];
  private ws!: WebSocket;
  private waiters: (() => void)[] = [];
  private sent: number[] = [];
  private closed: string | null = null;

  constructor(
    readonly server: Server,
    readonly account: Account,
  ) {}

  open() {
    const url = new URL('/ws', this.server.url);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(url, { headers: { cookie: this.account.cookie, origin: this.server.url } });
    this.ws.on('message', (raw: Buffer) => {
      const m = JSON.parse(raw.toString()) as ServerMessage;
      if (m.type === 'table') this.view = m.table;
      if (m.type === 'error') this.errors.push(m.code);
      this.seq++;
      this.waiters.splice(0).forEach((w) => w());
    });
    this.ws.on('close', (code, reason) => (this.closed = `socket closed (${code} ${String(reason)})`));
    return new Promise<void>((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', reject);
    });
  }

  async send(m: ClientMessage) {
    const now = Date.now();
    this.sent = this.sent.filter((t) => now - t < RATE_WINDOW_MS);
    if (this.sent.length >= RATE_MAX) await new Promise((r) => setTimeout(r, this.sent[0]! + RATE_WINDOW_MS - now));
    this.sent.push(Date.now());
    this.ws.send(JSON.stringify(m));
  }

  async until(pred: () => boolean, ms = 5000) {
    const end = Date.now() + ms;
    while (!pred()) {
      if (this.closed) throw new Error(`${this.account.name}: ${this.closed}`);
      if (Date.now() > end) throw new Error(`${this.account.name}: timed out; errors: ${this.errors.join(', ')}`);
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 50);
      });
    }
  }

  close() {
    this.ws.close();
  }
}
