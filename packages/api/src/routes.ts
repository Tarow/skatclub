import type { OIDC_PROVIDER } from './protocol.ts';
import type {
  AccountPatch,
  AuthPatch,
  CreateTable,
  CreateUser,
  Credentials,
  DeleteUser,
  GuestSignIn,
  OidcTest,
  PasswordChange,
  Registration,
  UserPatch,
} from './requests.ts';
import type {
  Account,
  AccountWithPassword,
  AdminAuth,
  ArchivedList,
  AuthConfig,
  Created,
  Hand,
  MyStats,
  Ok,
  OidcTestResult,
  Stats,
  TableList,
} from './responses.ts';

/** where the OIDC provider sends the browser back to, as hash routes of the web app */
export interface OidcRedirect {
  provider: typeof OIDC_PROVIDER;
  callbackURL: string;
  errorCallbackURL: string;
}

/** Every HTTP route the web app calls, keyed "METHOD path", with its request body and response body. */
export interface Routes {
  'GET /api/config/auth': { res: AuthConfig };
  'GET /api/me': { res: Account };
  'PATCH /api/account': { body: AccountPatch; res: Account };
  'POST /api/account/password': { body: PasswordChange; res: Account };
  'DELETE /api/account/oidc': { res: Account };
  'GET /api/tables': { res: TableList };
  'GET /api/tables/archived?offset=:offset': { res: ArchivedList };
  'GET /api/tables/code/:code': { res: Created };
  'POST /api/tables': { body: CreateTable; res: Created };
  'GET /api/tables/:id/hands/:no': { res: Hand };
  'GET /api/users/:id/stats': { res: Stats };
  'GET /api/me/stats?year=:year&tz=:tz': { res: MyStats };
  'GET /api/admin/users': { res: Account[] };
  'POST /api/admin/users': { body: CreateUser; res: AccountWithPassword };
  'PATCH /api/admin/users/:id': { body: UserPatch; res: Account };
  'POST /api/admin/users/:id/reset-password': { res: AccountWithPassword };
  'DELETE /api/admin/users/:id': { body: DeleteUser; res: Ok };
  'GET /api/admin/auth': { res: AdminAuth };
  'PUT /api/admin/auth': { body: AuthPatch; res: AdminAuth };
  'POST /api/admin/auth/test': { body: OidcTest; res: OidcTestResult };
  // Better Auth, mounted by the server under /api/auth; the app only reads the session cookie these set
  'POST /api/auth/sign-up/email': { body: Registration; res: unknown };
  'POST /api/auth/sign-in/username': { body: Credentials; res: unknown };
  'POST /api/auth/sign-in/anonymous': { body: GuestSignIn; res: unknown };
  'POST /api/auth/sign-in/social': { body: OidcRedirect; res: { url: string } };
  'POST /api/auth/link-social': { body: OidcRedirect; res: { url: string } };
  'POST /api/auth/sign-out': { res: unknown };
}

export type Route = keyof Routes;
type PathOf<R extends string> = R extends `${string} ${infer P}` ? P : never;
type ParamNames<P extends string> = P extends `${string}:${infer N}/${infer Rest}`
  ? N | ParamNames<Rest>
  : P extends `${string}:${infer N}&${infer Rest}`
    ? N | ParamNames<Rest>
    : P extends `${string}:${infer N}`
      ? N
      : never;

/** the arguments after the route: path parameters when the path has any, then the body when the route takes one */
export type RouteArgs<R extends Route> = [
  ...([ParamNames<PathOf<R>>] extends [never] ? [] : [params: Record<ParamNames<PathOf<R>>, string | number>]),
  ...(Routes[R] extends { body: infer B } ? (undefined extends B ? [body?: B] : [body: B]) : []),
];
