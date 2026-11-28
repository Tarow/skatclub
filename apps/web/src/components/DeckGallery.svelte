<script lang="ts">
  import { fullDeck, sortHand } from '@skat/engine';
  import { settings } from '../lib/settings.svelte';
  import PlayingCard from './PlayingCard.svelte';

  const cards = sortHand(fullDeck(), { kind: 'grand' });
</script>

<section class="gallery">
  <header>
    <h1>{settings.deck.name}</h1>
    <p>Alle 32 Karten in den Größen der Spielansicht.</p>
  </header>
  {#each ['lg', 'md', 'sm', 'xs'] as size (size)}
    <div class="row">
      {#each cards as c (c)}<PlayingCard card={c} size={size as 'lg'} />{/each}
      <PlayingCard size={size as 'lg'} />
    </div>
  {/each}
</section>

<style>
  .gallery {
    display: grid;
    gap: var(--sp-8);
  }
  header {
    display: grid;
    gap: var(--sp-2);
  }
  h1 {
    font-size: var(--fs-2xl);
  }
  p {
    color: var(--c-text-2);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-3);
    padding: var(--sp-6);
    border-radius: var(--r-lg);
    background: radial-gradient(120% 100% at 50% 0%, var(--c-felt-700), var(--c-felt-900));
  }
</style>
