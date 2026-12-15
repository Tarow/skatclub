<script lang="ts">
  import { type Rank, SUITS, cardOf } from '@skat/engine';
  import { DECKS, type DeckId } from '../../lib/deck';
  import { links } from '../../lib/routes';
  import { settings } from '../../lib/settings.svelte';
  import { m } from '../../paraglide/messages.js';
  import Brand from '../../components/shell/Brand.svelte';
  import PlayingCard from '../../components/cards/PlayingCard.svelte';
  import Segmented from '../../components/ui/Segmented.svelte';

  let deck = $state<DeckId>(settings.deckId);
  const ranks: Rank[] = ['A', '10', 'K', 'Q', 'J', '9', '8', '7'];
</script>

<section class="gallery">
  <!-- desktop: this header is the top bar (the app's own one is hidden), as in the design -->
  <header>
    <span class="brand"><Brand /></span>
    <a class="back" href={links.settings}>{m.nav_back_settings()}</a>
    <h1 class="display">{m.deck_title()}</h1>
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
        {#each ranks as r (r)}<PlayingCard card={cardOf(s, r)} {deck} />{/each}
      </div>
    </div>
  {/each}
</section>

<style>
  @import '../../styles/breakpoints.css';

  :global(.shell:has(.gallery) > .top) {
    display: none;
  }
  .gallery {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  header {
    display: flex;
    align-items: center;
    gap: 22px;
    height: 72px;
    margin: calc(-1 * var(--sp-1)) 0 -8px;
  }
  .brand {
    margin-right: 12px;
  }
  .back {
    flex: none;
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 16px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    font-size: 1.375rem;
    font-stretch: 100%;
  }
  .switch {
    width: 300px;
    margin-left: auto;
  }
  /* fixed card width, so all 32 cards fit one desktop screen as in the design */
  .row {
    display: grid;
    grid-template-columns: 110px repeat(8, 104px);
    align-items: center;
    gap: 14px;
    padding: 0 12px;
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
  @media (max-width: 1100px) {
    .row {
      grid-template-columns: 110px repeat(8, minmax(0, 1fr));
    }
  }
  @media (--phone) {
    .gallery {
      gap: 12px;
    }
    header {
      flex-direction: column;
      align-items: stretch;
      gap: 16px;
      height: auto;
      margin: 0;
    }
    .brand {
      display: none;
    }
    .back {
      align-self: flex-start;
    }
    h1 {
      padding: 0 2px;
      font-size: var(--fs-3xl);
      font-stretch: var(--wdth-title, 120%);
    }
    .switch {
      width: auto;
      margin: 0;
    }
    .row {
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      padding: 0;
    }
    h2 {
      grid-column: 1 / -1;
    }
  }
</style>
