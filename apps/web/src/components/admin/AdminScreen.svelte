<script lang="ts">
  import type { Me } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';
  import AdminAuth from './AdminAuth.svelte';
  import AdminUsers from './AdminUsers.svelte';

  let { me, tab }: { me: Me; tab: 'users' | 'auth' } = $props();
  let count = $state<number | null>(null);
</script>

<section class="admin">
  <a class="back" href="#/settings">{m.nav_back_settings()}</a>
  <nav class="side" aria-label={m.adm_title()}>
    <span class="kicker">{m.adm_title()}</span>
    <a href="#/admin/users" class:on={tab === 'users'} aria-current={tab === 'users' ? 'page' : undefined}>
      {m.adm_accounts()}{#if count !== null}<span>{count}</span>{/if}
    </a>
    <a href="#/admin/auth" class:on={tab === 'auth'} aria-current={tab === 'auth' ? 'page' : undefined}>
      {m.adm_signin()}
    </a>
    <p class="hint">{m.adm_only()}</p>
  </nav>
  <div class="main">
    {#if !me.isAdmin}
      <p class="panel denied">{m.adm_only()}</p>
    {:else if tab === 'users'}
      <AdminUsers {me} onCount={(n) => (count = n)} />
    {:else}
      <AdminAuth />
    {/if}
  </div>
</section>

<style>
  .admin {
    display: grid;
    grid-template-columns: 220px minmax(0, 1fr);
    gap: 28px;
    align-items: start;
  }
  .back {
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
    color: var(--c-muted);
  }
  .side a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: var(--tap);
    padding: 0 16px;
    border-radius: 22px;
    font-size: var(--fs-md);
    font-weight: 800;
    color: var(--c-ink);
    text-decoration: none;
  }
  .side a.on {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .side a span {
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .hint {
    margin-top: 14px;
    padding: 12px 14px;
    border-radius: 16px;
    background: var(--c-chip);
    font-size: var(--fs-xs);
    font-weight: 600;
    line-height: 1.45;
  }
  .main {
    min-width: 0;
  }
  .denied {
    padding: var(--sp-5);
  }

  @media (max-width: 1000px) {
    .admin {
      grid-template-columns: 1fr;
      gap: 12px;
      max-width: 36rem;
    }
    .back {
      display: block;
      justify-self: start;
      font-weight: 700;
      color: var(--c-muted);
      text-decoration: none;
    }
    .side {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0;
      padding: 3px;
      border: var(--bw) solid var(--c-ink);
      border-radius: 26px;
      background: var(--c-white);
    }
    .kicker,
    .hint {
      display: none;
    }
    .side a {
      justify-content: center;
      gap: 6px;
    }
  }
</style>
