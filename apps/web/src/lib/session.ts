import { links, go } from './routes';
import { api } from './api';

// App registers what happens after signing out; any screen's menu can then sign out
let signedOut = () => {};
export const onSignedOut = (fn: () => void) => (signedOut = fn);

export async function logout() {
  await api('POST /api/auth/sign-out');
  go(links.lobby);
  signedOut();
}
