<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Me } from './lib/api';
  import { accountLocaleSaved, reconcileAccountLocale } from './lib/i18n.svelte';
  import { guestRoute, links, parseRoute } from './lib/routes';
  import { logout, onGuestSignOut, onSignedOut } from './lib/session';
  import AccountScreen from './components/AccountScreen.svelte';
  import AdminScreen from './components/admin/AdminScreen.svelte';
  import AppShell from './components/AppShell.svelte';
  import ArchiveScreen from './components/ArchiveScreen.svelte';
  import DeckGallery from './components/DeckGallery.svelte';
  import GuestSignOut from './components/GuestSignOut.svelte';
  import Lobby from './components/Lobby.svelte';
  import Login from './components/Login.svelte';
  import NewTable from './components/NewTable.svelte';
  import SetPasswordScreen from './components/SetPasswordScreen.svelte';
  import SettingsScreen from './components/SettingsScreen.svelte';
  import StatsScreen from './components/StatsScreen.svelte';
  import TableScreen from './components/table/TableScreen.svelte';
  import Toaster from './components/Toaster.svelte';

  let me = $state<Me | null>(null);
  let ready = $state(false);
  let hash = $state(location.hash);

  onMount(() => {
    const onHash = () => (hash = location.hash);
    window.addEventListener('hashchange', onHash);
    loadMe().finally(() => (ready = true));
    return () => window.removeEventListener('hashchange', onHash);
  });

  const route = $derived(me?.isGuest ? guestRoute(parseRoute(hash)) : parseRoute(hash));
  // a guest sent away from a screen they may not use lands on Tische, also in the address bar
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
    <Login onLogin={loadMe} />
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
        {#key route.userId}
          <StatsScreen userId={route.userId ?? me.id} {me} />
        {/key}
      {:else if route.name === 'account'}
        <AccountScreen {me} onChange={(a) => (me = a)} onLogout={logout} />
      {:else if route.name === 'admin'}
        <AdminScreen {me} tab={route.tab} />
      {:else if route.name === 'settings'}
        <SettingsScreen />
      {:else if route.name === 'deck'}
        <DeckGallery />
      {:else if route.name === 'archive'}
        <ArchiveScreen {me} />
      {:else if route.name === 'newTable'}
        <NewTable {me} />
      {:else}
        <Lobby {me} />
      {/if}
    </AppShell>
  {/if}
{/if}
{#if me?.isGuest}<GuestSignOut {me} bind:open={guestOutOpen} />{/if}
<Toaster />
