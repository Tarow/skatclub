import type { Account, ErrorParams, Route, RouteArgs, Routes } from '@skat/api';
import { errorText, reviveNames } from './errors';

export type { Account, AdminAuth, AuthConfig, Setting } from '@skat/api';

/** the signed-in user, as /api/me returns it */
export type Me = Account;

class RequestError extends Error {
  constructor(
    readonly code: string | undefined,
    readonly status: number,
    readonly params: ErrorParams = {},
  ) {
    super(errorText(code, params, status));
  }
  /** the message in the current language; use it where a language switch must update the text */
  get text() {
    return errorText(this.code, this.params, this.status);
  }
}

/** current-language text for anything a request threw */
export function describeError(e: unknown): string {
  if (e instanceof RequestError) return e.text;
  if (e instanceof Error) return e.message;
  return String(e);
}

/** calls a route of the shared contract, e.g. api('PATCH /api/admin/users/:id', { id }, patch) */
export async function api<R extends Route>(route: R, ...args: RouteArgs<R>): Promise<Routes[R]['res']> {
  const [method, template] = route.split(' ') as [string, string];
  const params = template.includes(':') ? (args.shift() as Record<string, string | number>) : {};
  const path = template.replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(String(params[k])));
  const body = method === 'GET' ? undefined : JSON.stringify(args[0] ?? {});
  const res = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body,
  });
  const text = await res.text();
  let data: { error?: string; params?: ErrorParams } = {};
  try {
    data = text ? JSON.parse(text, reviveNames) : {};
  } catch {
    /* non-JSON error page */
  }
  if (!res.ok) throw new RequestError(data.error, res.status, data.params);
  return data;
}
