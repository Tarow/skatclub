<script lang="ts">
  import { m } from '../../paraglide/messages.js';

  /** the last ten Alleinspiele, oldest first */
  let { results, max = 10, loading = false }: { results: boolean[]; max?: number; loading?: boolean } = $props();
</script>

{#if loading}
  <div class="placeholder"><span class="v"></span></div>
{:else if results.length}
  <ol class="dots" class:full={results.length >= max}>
    {#each results as won, i (i)}
      <li class:lost={!won} aria-label={won ? m.sheet_won() : m.sheet_lost()}>
        {#if !won}<span aria-hidden="true">✕</span>{/if}
      </li>
    {/each}
  </ol>
{:else}
  <p class="none">{m.st_no_solo()}</p>
{/if}

<style>
  .dots {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .dots.full {
    justify-content: space-between;
    gap: 0;
  }
  li {
    display: grid;
    place-items: center;
    flex: 0 1 22px;
    max-width: 22px;
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--fill);
  }
  li.lost {
    border: 2px solid var(--line);
    background: var(--alert);
    color: var(--ink);
    font-size: 11px;
    font-weight: 900;
  }
  .placeholder {
    display: flex;
    align-items: center;
    height: 34px;
  }
  .placeholder span {
    width: 100%;
    height: 22px;
  }
  .none {
    display: flex;
    align-items: center;
    height: 34px;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
</style>
