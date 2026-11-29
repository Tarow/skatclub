<script lang="ts">
  import { type Card, type Rank, SUITS } from '@skat/engine';
  import { DECKS, type DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import PlayingCard from './PlayingCard.svelte';
  import Segmented from './Segmented.svelte';

  let deck = $state<DeckId>(settings.deckId);
  const ranks: Rank[] = ['A', '10', 'K', 'Q', 'J', '9', '8', '7'];
</script>

<section class="gallery">
  <header>
    <h1 class="display">Karten</h1>
    <div class="switch">
      <Segmented
        bind:value={deck}
        label="Kartenblatt"
        height={40}
        options={[
          { value: 'french', label: 'Französisch' },
          { value: 'german', label: 'Deutsch' },
        ]}
      />
    </div>
  </header>

  {#each SUITS as s (s)}
    <div class="row">
      <h2>{DECKS[deck].suits[s].name}</h2>
      <div class="cards">
        {#each ranks as r (r)}<PlayingCard card={`${s}${r}` as Card} {deck} />{/each}
      </div>
    </div>
  {/each}

  {#if deck === 'german'}
    <p class="note">Index: U = Unter, O = Ober, K = König, A = Daus.</p>
  {:else}
    <p class="note">Index: B = Bube, D = Dame, K = König, A = Ass.</p>
  {/if}
</section>

<style>
  .gallery {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
    padding: 0 2px;
  }
  h1 {
    font-size: 2.25rem;
  }
  .switch {
    width: 300px;
  }
  /* fixed card width, so all 32 cards fit one desktop screen as in the design */
  .row {
    display: grid;
    grid-template-columns: 124px repeat(8, 100px);
    align-items: center;
    gap: 14px;
  }
  .cards {
    display: contents;
  }
  .cards :global(.card) {
    --w: 100%;
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--c-text-2);
  }
  @media (max-width: 1100px) {
    .row {
      grid-template-columns: 110px repeat(8, minmax(0, 1fr));
    }
  }
  @media (max-width: 760px) {
    header {
      flex-direction: column;
      align-items: stretch;
      padding-top: 0;
    }
    .switch {
      width: auto;
    }
    .row {
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
    }
    h2 {
      grid-column: 1 / -1;
    }
  }
</style>
