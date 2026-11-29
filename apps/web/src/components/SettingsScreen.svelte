<script lang="ts">
  import type { Card } from '@skat/engine';
  import type { Me } from '../lib/api';
  import { DECKS, type DeckId } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import Button from './Button.svelte';
  import PlayingCard from './PlayingCard.svelte';

  let { me, onLogout }: { me: Me; onLogout: () => void } = $props();

  const preview: Card[] = ['CJ', 'HA', 'D10'];
  const blurb: Record<DeckId, string> = { french: 'Turnierbild, 4 Farben', german: 'Eichel, Grün, Herz, Schellen' };
</script>

<section class="settings">
  <h1 class="display">Einstellungen</h1>

  <fieldset class="group">
    <div class="legend-row">
      <legend>Kartenblatt</legend>
      <span>nur auf diesem Gerät</span>
    </div>
    <div class="decks">
      {#each Object.values(DECKS) as d (d.id)}
        <label class="deck" class:on={settings.deckId === d.id}>
          <input type="radio" class="sr-only" name="deck" value={d.id} checked={settings.deckId === d.id} onchange={() => settings.set({ deck: d.id })} />
          <span class="fan" aria-hidden="true">
            {#each preview as c, i (c)}
              <span class="slot" style="--i:{i}"><PlayingCard card={c} deck={d.id} size="xs" /></span>
            {/each}
          </span>
          <span class="meta">
            <strong>{d.id === 'french' ? 'Französisch' : 'Deutsch'}</strong>
            <span>{blurb[d.id]}</span>
          </span>
          {#if settings.deckId === d.id}<span class="check" aria-hidden="true">✓</span>{/if}
        </label>
      {/each}
    </div>
    <a class="all" href="#/deck">Alle 32 Karten ansehen</a>
  </fieldset>

  <div class="panel list">
    <label class="opt">
      <span>
        <strong>Reduzierte Bewegung</strong>
        <small>Karten blenden ein statt zu fliegen. Folgt sonst dem System.</small>
      </span>
      <input class="switch" type="checkbox" role="switch" checked={settings.reducedMotion} onchange={(e) => settings.set({ reducedMotion: e.currentTarget.checked })} />
    </label>
    <label class="opt">
      <span>
        <strong>Karte mit Doppeltipp spielen</strong>
        <small>Aus: einmal tippen wählt, Knopf spielt.</small>
      </span>
      <input class="switch" type="checkbox" role="switch" checked={settings.doubleTap} onchange={(e) => settings.set({ doubleTap: e.currentTarget.checked })} />
    </label>
  </div>

  <div class="panel account">
    <div>
      <strong>{me.username}</strong>
      <span>angemeldet auf diesem Gerät</span>
    </div>
    <Button size="sm" onclick={onLogout}>Abmelden</Button>
  </div>
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: 12px;
    max-width: 36rem;
  }
  h1 {
    font-size: 2.25rem;
    padding: var(--sp-4) 2px var(--sp-3);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 12px;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .legend-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  legend {
    float: left;
    padding: 0;
    font-size: var(--fs-lg);
    font-weight: 900;
  }
  .legend-row span {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--c-muted);
  }
  .decks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .deck {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border: 2px solid var(--c-line-soft);
    border-radius: 22px;
    background: var(--c-white);
    cursor: pointer;
  }
  .deck.on {
    border: 3px solid var(--c-ink);
    box-shadow: var(--sh-pop);
  }
  .deck:has(:focus-visible) {
    outline: 3px solid var(--c-cobalt);
    outline-offset: 4px;
  }
  .fan {
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .slot:nth-child(1) {
    transform: rotate(-8deg) translateX(8px);
  }
  .slot:nth-child(2) {
    z-index: 1;
  }
  .slot:nth-child(3) {
    transform: rotate(8deg) translateX(-8px);
  }
  .slot :global(.card) {
    --w: 46px;
  }
  .meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .meta strong {
    font-size: var(--fs-md);
    font-weight: 900;
  }
  .meta span {
    font-size: var(--fs-xs);
    color: var(--c-muted);
  }
  .check {
    position: absolute;
    right: 10px;
    top: 10px;
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border: 2px solid var(--c-ink);
    border-radius: 50%;
    background: var(--c-you);
    font-size: var(--fs-sm);
    font-weight: 900;
  }
  .all {
    display: grid;
    place-items: center;
    height: 48px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 24px;
    background: var(--c-white);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  .list {
    margin-top: 4px;
    padding: 4px 16px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
    cursor: pointer;
  }
  .opt + .opt {
    border-top: 1.5px solid var(--c-line);
  }
  .opt span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .opt small {
    font-size: var(--fs-xs);
    line-height: 1.35;
    color: var(--c-muted);
  }
  .account {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: 12px 16px;
  }
  .account div {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .account strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .account span {
    font-size: var(--fs-xs);
    color: var(--c-muted);
  }
  @media (max-width: 760px) {
    h1 {
      padding-top: 0;
    }
  }
</style>
