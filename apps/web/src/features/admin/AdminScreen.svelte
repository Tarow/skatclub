<script lang="ts">
  import { links } from '../../lib/routes';
  import type { Me } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';
  import PageHead from '../../components/ui/PageHead.svelte';
  import AdminAuth from './AdminAuth.svelte';
  import AdminUsers from './AdminUsers.svelte';

  let { me, tab }: { me: Me; tab: 'users' | 'auth' } = $props();
  let count = $state<number | null>(null);
</script>

<section class="admin">
  <div class="phone-head"><PageHead title={m.adm_title()} /></div>
  <nav class="side" aria-label={m.adm_title()}>
    <span class="kicker">{m.adm_title()}</span>
    <a href={links.admin('users')} class:on={tab === 'users'} aria-current={tab === 'users' ? 'page' : undefined}>
      {m.adm_accounts()}{#if count !== null}<span>{count}</span>{/if}
    </a>
    <a href={links.admin('auth')} class:on={tab === 'auth'} aria-current={tab === 'auth' ? 'page' : undefined}>
      {m.adm_signin()}
    </a>
  </nav>
  <div class="main">
    {#if !me.isAdmin}
      <p class="panel denied">{m.error_admin_only()}</p>
    {:else if tab === 'users'}
      <AdminUsers {me} onCount={(n) => (count = n)} />
    {:else}
      <AdminAuth />
    {/if}
  </div>
</section>

<style>
  @import '../../styles/breakpoints.css';

  .admin {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 28px;
    align-items: start;
  }
  .phone-head {
    display: none;
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .kicker {
    padding: 0 16px 6px;
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .side a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--tap);
    padding: 0 16px;
    border-radius: calc(22px * var(--radius-scale));
    font-size: var(--fs-md);
    font-weight: 800;
    color: var(--ink);
    text-decoration: none;
  }
  .side a.on {
    background: var(--fill);
    color: var(--onFill);
  }
  .side a span {
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .main {
    min-width: 0;
  }
  .denied {
    padding: var(--sp-5);
  }

  @media (--single-column) {
    .admin {
      grid-template-columns: 1fr;
      gap: 12px;
      max-width: 36rem;
    }
    .phone-head {
      display: block;
    }
    .side {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0;
      padding: 3px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(26px * var(--radius-scale));
      background: var(--surface);
    }
    /* the page title already says it */
    .kicker {
      display: none;
    }
    .side a {
      justify-content: center;
      gap: 6px;
    }
    .side a span {
      display: none;
    }
  }
</style>
