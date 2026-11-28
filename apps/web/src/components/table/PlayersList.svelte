<script lang="ts">
  import { socket } from '../../lib/socket.svelte';
  import Avatar from '../Avatar.svelte';
  import Button from '../Button.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
  const t = $derived(m.t);
  const running = $derived(!!m.h && m.h.phase !== 'done');

  function role(id: number, active: boolean, online: boolean) {
    const parts: string[] = [];
    if (running && t.dealer === id) parts.push('gibt');
    if (running && t.players.includes(id)) parts.push('spielt');
    if (!parts.length) parts.push(!active ? 'macht Pause' : running ? 'schaut zu' : 'bereit');
    else if (!active) parts.push('danach Pause');
    if (!online) parts.push('offline');
    return parts.join(', ');
  }
</script>

<ul class="list">
  {#each t.members as x (x.userId)}
    <li>
      <a href="#/stats/{x.userId}" class="p" title="Statistik von {x.name}">
        <Avatar name={x.name} id={x.userId} size="2rem" offline={!x.online} />
        <span class="who">
          <span class="nm">{x.name}{#if x.userId === m.me.id}<span class="you">&nbsp;(du)</span>{/if}</span>
          <span class="role">{role(x.userId, x.active, x.online)}</span>
        </span>
        {#if x.userId === t.hostId}<span class="host">Gastgeber</span>{/if}
      </a>
    </li>
  {/each}
</ul>
<div class="actions">
  {#if m.myMember}
    <Button size="sm" variant="secondary" onclick={() => socket.send({ type: 'setActive', active: !m.myMember!.active })}>
      {m.myMember.active ? 'Pause machen' : 'Wieder mitspielen'}
    </Button>
  {/if}
  {#if m.isHost && running}
    <Button size="sm" variant="quiet" onclick={() => socket.send({ type: 'abort' })}>Neu geben</Button>
  {/if}
</div>

<style>
  .list {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 2px;
  }
  .p {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-2);
    border-radius: var(--r-md);
    text-decoration: none;
    transition: background var(--dur-2);
  }
  .p:hover {
    background: var(--c-surface-2);
  }
  .who {
    display: grid;
    margin-right: auto;
    min-width: 0;
  }
  .nm {
    font-weight: var(--fw-semibold);
    font-size: var(--fs-md);
  }
  .you {
    color: var(--c-text-3);
    font-weight: var(--fw-regular);
  }
  .role {
    font-size: var(--fs-xs);
    color: var(--c-text-3);
  }
  .host {
    padding: 2px 8px;
    border-radius: var(--r-pill);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--c-gold);
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.4);
  }
  .actions {
    display: flex;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-2) 0;
  }
</style>
