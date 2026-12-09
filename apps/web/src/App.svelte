<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Me } from './lib/api';
  import { accountLocaleSaved, reconcileAccountLocale } from './lib/i18n.svelte';
  import { logout, onSignedOut } from './lib/session';
  import AccountScreen from './components/AccountScreen.svelte';
  import AdminScreen from './components/admin/AdminScreen.svelte';
  import AppShell from './components/AppShell.svelte';
  import ArchiveScreen from './components/ArchiveScreen.svelte';
  import DeckGallery from './components/DeckGallery.svelte';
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
  let route = $state(location.hash);

  onMount(() => {
    const onHash = () => (route = location.hash);
    window.addEventListener('hashchange', onHash);
    loadMe().finally(() => (ready = true));
    return () => window.removeEventListener('hashchange', onHash);
  });

  // #/table/:id, …/liste, …/liste/:handNo, …/auswertung and …/spieler/:userId all stay on the same table connection
  const tableRoute = $derived(
    route.match(/^#\/table\/(\d+)(?:\/(liste|auswertung)(?:\/(\d+))?(?:\/spieler\/(\d+))?)?/),
  );
  const statsId = $derived(route.match(/^#\/stats(?:\/(\d+))?/));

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
  {:else if tableRoute}
    {#key tableRoute[1]}
      <TableScreen
        {me}
        tableId={+tableRoute[1]!}
        view={(tableRoute[2] as 'liste' | 'auswertung' | undefined) ?? 'table'}
        handNo={tableRoute[3] ? +tableRoute[3] : null}
        playerId={tableRoute[4] ? +tableRoute[4] : null} />
    {/key}
  {:else}
    <AppShell {me}>
      {#if statsId}
        {#key statsId[1]}
          <StatsScreen userId={statsId[1] ? +statsId[1] : me.id} {me} />
        {/key}
      {:else if route.startsWith('#/account')}
        <AccountScreen {me} onChange={(a) => (me = a)} onLogout={logout} />
      {:else if route.startsWith('#/admin')}
        <AdminScreen {me} tab={route.startsWith('#/admin/auth') ? 'auth' : 'users'} />
      {:else if route.startsWith('#/settings')}
        <SettingsScreen />
      {:else if route.startsWith('#/deck')}
        <DeckGallery />
      {:else if route.startsWith('#/archiv')}
        <ArchiveScreen {me} />
      {:else if route.startsWith('#/new')}
        <NewTable {me} />
      {:else}
        <Lobby {me} />
      {/if}
    </AppShell>
  {/if}
{/if}
<Toaster />
