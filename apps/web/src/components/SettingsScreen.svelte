<script lang="ts">
  import type { Card } from '@skat/engine';
  import { DECKS, type DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import PlayingCard from './PlayingCard.svelte';

  const preview: Card[] = ['CJ', 'SQ', 'HA', 'D10'];
</script>

<section class="settings">
  <header>
    <h1>Einstellungen</h1>
    <p>Gilt für dieses Gerät. Deine Mitspieler sehen ihr eigenes Blatt.</p>
  </header>

  <fieldset class="group">
    <legend>Kartenblatt</legend>
    <div class="decks" role="radiogroup" aria-label="Kartenblatt">
      {#each Object.values(DECKS) as d (d.id)}
        <label class="deck" class:on={settings.deckId === d.id}>
          <input
            type="radio"
            name="deck"
            value={d.id}
            checked={settings.deckId === d.id}
            onchange={() => settings.set({ deck: d.id as DeckId })}
          />
          <span class="fan" aria-hidden="true">
            {#each preview as c, i (c)}
              <span class="slot" style="--i:{i}">
                <PlayingCard card={c} deck={d.id} size="md" />
              </span>
            {/each}
          </span>
          <span class="meta">
            <strong>{d.name}</strong>
            <span>{d.description}</span>
          </span>
        </label>
      {/each}
    </div>
    <a class="all" href="#/deck">Alle Karten ansehen</a>
  </fieldset>

  <fieldset class="group">
    <legend>Darstellung</legend>
    <label class="row">
      <span class="meta">
        <strong>Animationen reduzieren</strong>
        <span>Karten erscheinen ohne Bewegung. Die Systemeinstellung wird immer berücksichtigt.</span>
      </span>
      <input
        class="switch"
        type="checkbox"
        role="switch"
        checked={settings.reducedMotion}
        onchange={(e) => settings.set({ reducedMotion: e.currentTarget.checked })}
      />
    </label>
  </fieldset>
</section>

<style>
  .settings {
    display: grid;
    gap: var(--sp-10);
    max-width: 46rem;
  }
  header {
    display: grid;
    gap: var(--sp-2);
  }
  h1 {
    font-size: var(--fs-3xl);
    letter-spacing: var(--tracking-display);
  }
  header p {
    color: var(--c-text-2);
  }
  .group {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    gap: var(--sp-4);
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-4);
    font-size: var(--fs-lg);
    font-weight: var(--fw-bold);
  }
  .decks {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: var(--sp-3);
  }
  .deck {
    display: grid;
    align-content: start;
    gap: var(--sp-4);
    padding: var(--sp-5);
    border-radius: var(--r-lg);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
    cursor: pointer;
    transition: box-shadow var(--dur-2);
  }
  .deck:hover {
    box-shadow: inset 0 0 0 1px var(--c-border-strong);
  }
  .deck.on {
    box-shadow: inset 0 0 0 1.5px var(--c-gold);
  }
  .deck input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .deck:has(input:focus-visible) {
    outline: 2px solid var(--c-gold);
    outline-offset: 2px;
  }
  .fan {
    display: flex;
    justify-content: center;
    padding: var(--sp-4) 0 var(--sp-2);
    border-radius: var(--r-md);
    background: radial-gradient(120% 120% at 50% 0%, var(--c-felt-700), var(--c-felt-900));
  }
  .slot {
    margin: 0 -0.4rem;
    transform: rotate(calc((var(--i) - 1.5) * 6deg)) translateY(calc(var(--i) * 0px));
    transform-origin: 50% 120%;
  }
  .meta {
    display: grid;
    gap: var(--sp-1);
  }
  .meta strong {
    font-weight: var(--fw-semibold);
  }
  .meta span {
    color: var(--c-text-2);
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
  }
  .all {
    justify-self: start;
    color: var(--c-gold);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    text-decoration: none;
  }
  .all:hover {
    text-decoration: underline;
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-6);
    padding: var(--sp-5);
    border-radius: var(--r-lg);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
    cursor: pointer;
  }
</style>
