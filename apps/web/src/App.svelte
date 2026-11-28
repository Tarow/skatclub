<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type Me } from './lib/api';
  import Login from './components/Login.svelte';
  import Lobby from './components/Lobby.svelte';
  import TableScreen from './components/TableScreen.svelte';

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

  async function logout() {
    await api('/api/logout', {});
    me = null;
    location.hash = '#/';
  }
</script>

{#if !ready}
  <div></div>
{:else if !me}
  <Login onLogin={(u) => (me = u)} />
{:else if tableId}
  {#key tableId}
    <TableScreen {me} tableId={+tableId} />
  {/key}
{:else}
  <Lobby {me} onLogout={logout} />
{/if}
