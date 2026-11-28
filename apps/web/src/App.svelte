<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Me } from './lib/api';
  import AppShell from './components/AppShell.svelte';
  import DeckGallery from './components/DeckGallery.svelte';
  import Lobby from './components/Lobby.svelte';
  import Login from './components/Login.svelte';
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
    api<Me>('/api/me')
      .then((u) => (me = u))
      .catch(() => {})
      .finally(() => (ready = true));
    return () => window.removeEventListener('hashchange', onHash);
  });

  const tableId = $derived(route.match(/^#\/table\/(\d+)/)?.[1]);
  const statsId = $derived(route.match(/^#\/stats(?:\/(\d+))?/));

  async function logout() {
    await api('/api/logout', {});
    me = null;
    location.hash = '#/';
  }
</script>

{#if ready}
  {#if !me}
    <Login onLogin={(u) => (me = u)} />
  {:else if tableId}
    {#key tableId}
      <TableScreen {me} tableId={+tableId} />
    {/key}
  {:else}
    <AppShell {me} {route} onLogout={logout}>
      {#if statsId}
        {#key statsId[1]}
          <StatsScreen userId={statsId[1] ? +statsId[1] : me.id} {me} />
        {/key}
      {:else if route.startsWith('#/settings')}
        <SettingsScreen />
      {:else if route.startsWith('#/deck')}
        <DeckGallery />
      {:else}
        <Lobby {me} />
      {/if}
    </AppShell>
  {/if}
{/if}
<Toaster />
