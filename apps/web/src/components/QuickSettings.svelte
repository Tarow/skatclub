<script lang="ts">
  import type { DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import { m } from '../paraglide/messages.js';
  import Segmented from './Segmented.svelte';

  type Item = 'sound' | 'motion' | 'deck';
  let { items }: { items: Item[] } = $props();
</script>

{#each items as it (it)}
  {#if it === 'deck'}
    <div class="qs">
      <span>{m.set_deck()}</span>
      <Segmented
        bind:value={() => settings.deckId, (deck: DeckId) => settings.set({ deck })}
        label={m.set_deck()}
        height={36}
        options={[
          { value: 'french', label: m.set_deck_french() },
          { value: 'german', label: m.set_deck_german() },
        ]} />
    </div>
  {:else}
    {@const key = it === 'sound' ? 'turnSound' : 'reducedMotion'}
    <label class="qs">
      <span>{it === 'sound' ? m.set_turn_sound() : m.set_reduced()}</span>
      <input
        class="switch"
        type="checkbox"
        role="switch"
        checked={settings[key]}
        onchange={(e) => settings.set({ [key]: e.currentTarget.checked })} />
    </label>
  {/if}
{/each}

<style>
  .qs {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 48px;
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .qs + .qs {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .qs :global(.seg) {
    flex: none;
    width: auto;
    border-width: var(--bw-thin);
  }
  .qs :global(.seg button) {
    padding: 0 12px;
    font-size: var(--fs-xs);
  }
</style>
