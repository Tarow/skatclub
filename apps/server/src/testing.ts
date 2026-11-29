/** name=value pairs of all cookies a response sets, for the next request */
export const cookiesOf = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0]!)
    .filter((c) => !c.endsWith('='));

/** the session cookie a response sets, or '' */
export const sessionCookie = (res: Response) => cookiesOf(res).find((c) => c.startsWith('skat.session_token=')) ?? '';
