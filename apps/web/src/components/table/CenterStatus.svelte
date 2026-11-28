<script lang="ts">
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
  const h = $derived(m.h!);
  const log = $derived(h.bidLog.slice(-4));
  const actor = $derived(h.toAct === null ? '' : h.toAct === m.you ? 'Du bist dran' : `${m.seatName(h.toAct)} ist dran`);
</script>

<div class="status" aria-live="polite">
  {#if h.phase === 'bidding'}
    <span class="label">Reizen</span>
    {#key h.bidding.value}<span class="value">{h.bidding.value || 18}</span>{/key}
    <span class="sub">{h.bidding.value ? actor : `Noch kein Gebot. ${actor}.`}</span>
    {#if log.length}
      <ol class="log" aria-label="Reizverlauf">
        {#each log as e, i (i + '-' + h.bidLog.length)}
          <li class:pass={e.action.type === 'pass'}>
            <span>{m.seatName(e.seat)}</span>
            <strong>{e.action.type === 'bid' ? e.action.value : e.action.type === 'hold' ? 'Ja' : 'Passe'}</strong>
          </li>
        {/each}
      </ol>
    {/if}
  {:else}
    <span class="label">{h.phase === 'skat' ? 'Skat' : 'Ansage'}</span>
    <span class="value">{h.bid}</span>
    <span class="sub">
      {h.declarer === m.you
        ? h.phase === 'skat'
          ? 'Du spielst. Nimm den Skat auf oder spiel Hand.'
          : 'Wähle dein Spiel.'
        : `${m.seatName(h.declarer ?? 0)} ${h.phase === 'skat' ? 'entscheidet über den Skat' : 'sagt das Spiel an'}.`}
    </span>
  {/if}
</div>

<style>
  .status {
    display: grid;
    justify-items: center;
    gap: var(--sp-1);
    text-align: center;
    color: var(--c-on-felt-2);
  }
  .label {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--c-on-felt-3);
  }
  .value {
    font-size: var(--fs-4xl);
    font-weight: var(--fw-heavy);
    letter-spacing: var(--tracking-display);
    color: var(--c-on-felt);
    line-height: 1.05;
    animation: tick var(--dur-3) var(--ease-out);
  }
  @keyframes tick {
    from {
      opacity: 0.2;
      transform: translateY(6px);
    }
  }
  .sub {
    font-size: var(--fs-sm);
  }
  .log {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-1);
    margin: var(--sp-3) 0 0;
    padding: 0;
    list-style: none;
  }
  .log li {
    display: flex;
    gap: 6px;
    padding: 4px 10px;
    border-radius: var(--r-pill);
    background: rgb(0 0 0 / 0.16);
    font-size: var(--fs-xs);
  }
  .log strong {
    color: var(--c-on-felt);
  }
  .log li.pass strong {
    color: var(--c-on-felt-3);
    font-weight: var(--fw-medium);
  }
</style>
