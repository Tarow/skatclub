<script lang="ts">
  import { socket } from '../../lib/socket.svelte';
  import Avatar from '../Avatar.svelte';
  import Button from '../Button.svelte';
  import type { TableModel } from './model';

  let { m, oninvite, copied }: { m: TableModel; oninvite: () => void; copied: boolean } = $props();

  const t = $derived(m.t);
  const present = $derived(t.members.filter((x) => x.active && x.online));
  const missing = $derived(Math.max(0, 3 - present.length));
  const rules = $derived(
    [t.settings.ramsch && 'Ramsch', t.settings.kontra && 'Kontra und Re', t.settings.bock && 'Bockrunden'].filter(Boolean) as string[],
  );
</script>

<div class="room">
  <div class="seats" aria-label="Am Tisch">
    {#each t.members as x (x.userId)}
      <div class="p" class:away={!x.online || !x.active}>
        <Avatar name={x.name} id={x.userId} size="3.5rem" offline={!x.online} />
        <span>{x.userId === m.me.id ? 'Du' : x.name}</span>
      </div>
    {/each}
    {#each Array(missing) as _, i (i)}
      <div class="p empty" aria-hidden="true"><span class="ph"></span><span>frei</span></div>
    {/each}
  </div>

  <div class="copy">
    <h2>{missing ? 'Warten auf Mitspieler' : 'Der Tisch ist bereit'}</h2>
    <p>
      {#if missing}
        Es {missing === 1 ? 'fehlt noch eine Person' : `fehlen noch ${missing} Personen`}. Teile den Link mit deiner Runde.
      {:else if m.isHost}
        {present.length} am Tisch. {present.length > 3 ? 'In jedem Spiel setzt jemand aus.' : 'Du kannst das erste Spiel geben.'}
      {:else}
        {m.nameOf(t.hostId)} startet das Spiel.
      {/if}
    </p>
    {#if rules.length}
      <ul class="rules">{#each rules as r (r)}<li>{r}</li>{/each}</ul>
    {/if}
  </div>

  <div class="actions">
    {#if m.isHost}
      <Button variant="primary" size="lg" disabled={missing > 0} onclick={() => socket.send({ type: 'start' })}>Spiel starten</Button>
    {/if}
    <Button variant="secondary" tone="felt" size={m.isHost ? 'lg' : 'md'} onclick={oninvite}>{copied ? 'Link kopiert' : 'Einladungslink kopieren'}</Button>
  </div>
</div>

<style>
  .room {
    place-self: center;
    display: grid;
    justify-items: center;
    gap: var(--sp-8);
    padding: var(--sp-8) var(--sp-4);
    max-width: 36rem;
    text-align: center;
    color: var(--c-on-felt);
  }
  .seats {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-5);
  }
  .p {
    display: grid;
    justify-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .p.away span:last-child {
    color: var(--c-on-felt-3);
  }
  .ph {
    width: 3.5rem;
    height: 3.5rem;
    border-radius: 50%;
    border: 1.5px dashed rgb(255 255 255 / 0.22);
  }
  .empty {
    color: var(--c-on-felt-3);
    font-weight: var(--fw-medium);
  }
  .copy {
    display: grid;
    gap: var(--sp-3);
    justify-items: center;
  }
  h2 {
    font-size: var(--fs-2xl);
    letter-spacing: var(--tracking-display);
  }
  p {
    color: var(--c-on-felt-2);
    line-height: var(--lh-body);
    max-width: 30rem;
  }
  .rules {
    display: flex;
    gap: var(--sp-2);
    margin: var(--sp-1) 0 0;
    padding: 0;
    list-style: none;
  }
  .rules li {
    padding: 4px 11px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.16);
    color: var(--c-on-felt-2);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
  }
  .actions {
    display: flex;
    gap: var(--sp-3);
    flex-wrap: wrap;
    justify-content: center;
  }
</style>
