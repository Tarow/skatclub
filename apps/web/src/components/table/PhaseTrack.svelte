<script lang="ts">
  import type { HandView } from '@skat/engine';

  let { h }: { h: HandView } = $props();

  const ramsch = $derived(h.game?.kind === 'ramsch');
  const steps = $derived(
    ramsch
      ? [{ id: 'bidding', label: 'Reizen' }, { id: 'playing', label: 'Ramsch' }]
      : [
          { id: 'bidding', label: 'Reizen' },
          { id: 'skat', label: 'Skat' },
          { id: 'declaring', label: 'Ansage' },
          { id: 'playing', label: 'Spiel' },
        ],
  );
  const current = $derived(h.phase === 'done' ? steps.length : steps.findIndex((s) => s.id === h.phase));
</script>

<ol class="track" aria-label="Spielphase">
  {#each steps as s, i (s.id)}
    <li class:done={i < current} class:now={i === current} aria-current={i === current ? 'step' : undefined}>
      <span class="dot" aria-hidden="true"></span>
      <span class="label">{s.label}</span>
    </li>
  {/each}
</ol>

<style>
  .track {
    display: flex;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px 4px 8px;
    border-radius: var(--r-pill);
    color: var(--c-on-felt-3);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    transition:
      color var(--dur-3),
      background var(--dur-3);
  }
  li + li::before {
    content: '';
    width: 10px;
    height: 1px;
    margin-left: -8px;
    margin-right: 2px;
    background: var(--c-felt-line);
  }
  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    opacity: 0.6;
  }
  .done {
    color: var(--c-on-felt-2);
  }
  .now {
    color: var(--c-on-felt);
    background: rgb(255 255 255 / 0.08);
  }
  .now .dot {
    background: var(--c-gold);
    opacity: 1;
    box-shadow: 0 0 0 3px rgb(198 166 107 / 0.25);
  }
</style>
