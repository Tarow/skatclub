import { links, go } from './routes';
import { api } from './api';

// App registers what happens after signing out; any screen's menu can then sign out
let signedOut = () => {};
export const onSignedOut = (fn: () => void) => (signedOut = fn);

// App asks a guest first, since a guest who signs out cannot come back; returns whether it took over
let confirmGuest = () => false;
export const onGuestSignOut = (fn: () => boolean) => (confirmGuest = fn);

/** what every sign-out button calls */
export async function logout() {
  if (!confirmGuest()) await signOutNow();
}

export async function signOutNow() {
  await api('POST /api/auth/sign-out');
  go(links.lobby);
  signedOut();
}
