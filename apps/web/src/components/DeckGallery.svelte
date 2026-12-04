<script lang="ts">
  import { type Card, type Rank, SUITS } from '@skat/engine';
  import { DECKS, type DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import { m } from '../paraglide/messages.js';
  import PageHead from './PageHead.svelte';
  import PlayingCard from './PlayingCard.svelte';
  import Segmented from './Segmented.svelte';

  let deck = $state<DeckId>(settings.deckId);
  const ranks: Rank[] = ['A', '10', 'K', 'Q', 'J', '9', '8', '7'];
  const COURTS: Rank[] = ['J', 'Q', 'K', 'A'];
  const index = $derived(
    m.deck_index({
      list: COURTS.map((r) => `${DECKS[deck].ranks[r].label} = ${DECKS[deck].ranks[r].name}`).join(', '),
    }),
  );
</script>

<section class="gallery">
  <header>
    <PageHead title={m.deck_title()} />
    <div class="switch">
      <Segmented
        bind:value={deck}
        label={m.set_deck()}
        height={40}
        options={[
          { value: 'french', label: m.set_deck_french() },
          { value: 'german', label: m.set_deck_german() },
        ]} />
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

  <p class="note">{index}</p>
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
