<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Me } from './lib/api';
  import { accountLocaleSaved, reconcileAccountLocale } from './lib/i18n.svelte';
  import { guestRoute, links, parseRoute } from './lib/routes';
  import { logout, onGuestSignOut, onSignedOut } from './lib/session';
  import AccountScreen from './features/account/AccountScreen.svelte';
  import AdminScreen from './features/admin/AdminScreen.svelte';
  import AppShell from './components/shell/AppShell.svelte';
  import ArchiveScreen from './features/archive/ArchiveScreen.svelte';
  import DeckScreen from './features/settings/DeckScreen.svelte';
  import GuestSignOut from './components/shell/GuestSignOut.svelte';
  import LobbyScreen from './features/lobby/LobbyScreen.svelte';
  import LoginScreen from './features/auth/LoginScreen.svelte';
  import NewTableScreen from './features/lobby/NewTableScreen.svelte';
  import SetPasswordScreen from './features/auth/SetPasswordScreen.svelte';
  import SettingsScreen from './features/settings/SettingsScreen.svelte';
  import StatsScreen from './features/stats/StatsScreen.svelte';
  import TableScreen from './features/table/TableScreen.svelte';
  import Toaster from './components/ui/Toaster.svelte';

  let me = $state<Me | null>(null);
  let ready = $state(false);
  let hash = $state(location.hash);

  onMount(() => {
    const onHash = () => (hash = location.hash);
    window.addEventListener('hashchange', onHash);
    void loadMe().finally(() => (ready = true));
    return () => window.removeEventListener('hashchange', onHash);
  });

  const route = $derived(me?.isGuest ? guestRoute(parseRoute(hash)) : parseRoute(hash));
  // a guest sent away from a screen they may not use lands on the lobby, also in the address bar
  $effect(() => {
    if (me?.isGuest && route.name === 'lobby' && parseRoute(hash).name !== 'lobby') {
      history.replaceState(null, '', links.lobby);
      hash = links.lobby;
    }
  });

  let guestOutOpen = $state(false);
  onGuestSignOut(() => !!me?.isGuest && (guestOutOpen = true));

  function setMe(u: Me) {
    me = u;
    // the account follows the person across devices, unless they just picked a language while signed out
    const save = reconcileAccountLocale(u.locale);
    // a pending one-time password blocks account changes; setting the password calls this again
    if (save && !u.mustChangePassword) api('PATCH /api/account', { locale: save }).then(accountLocaleSaved, () => {});
  }

  function loadMe() {
    return api('GET /api/me')
      .then(setMe)
      .catch(() => (me = null));
  }

  onSignedOut(() => (me = null));
</script>

{#if ready}
  {#if !me}
    <LoginScreen onLogin={loadMe} />
  {:else if me.mustChangePassword}
    <SetPasswordScreen {me} onDone={setMe} onLogout={logout} />
  {:else if route.name === 'table'}
    {#key route.tableId}
      <TableScreen
        {me}
        tableId={route.tableId}
        view={route.view}
        handNo={route.handNo}
        playerId={route.playerId}
        invite={route.invite} />
    {/key}
  {:else}
    <AppShell {me}>
      {#if route.name === 'stats'}
        <StatsScreen year={route.year} {me} />
      {:else if route.name === 'account'}
        <AccountScreen {me} onChange={(a) => (me = a)} onLogout={logout} />
      {:else if route.name === 'admin'}
        <AdminScreen {me} tab={route.tab} />
      {:else if route.name === 'settings'}
        <SettingsScreen />
      {:else if route.name === 'deck'}
        <DeckScreen />
      {:else if route.name === 'archive'}
        <ArchiveScreen {me} />
      {:else if route.name === 'newTable'}
        <NewTableScreen {me} />
      {:else}
        <LobbyScreen {me} />
      {/if}
    </AppShell>
  {/if}
{/if}
{#if me?.isGuest}<GuestSignOut {me} bind:open={guestOutOpen} />{/if}
<Toaster />
