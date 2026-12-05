<script lang="ts">
  import type { Card } from '@skat/engine';
  import { api } from '../lib/api';
  import { type Locale, locale } from '../lib/i18n.svelte';
  import { DECKS, type DeckId } from '../lib/deck';
  import { finePointer } from '../lib/pointer';
  import { type HighCard, settings } from '../lib/settings.svelte';
  import { THEMES, type ThemeId } from '../lib/theme';
  import { toasts } from '../lib/toast.svelte';
  import { m } from '../paraglide/messages.js';
  import LanguageSwitch from './LanguageSwitch.svelte';
  import PageHead from './PageHead.svelte';
  import PlayingCard from './PlayingCard.svelte';
  import Segmented from './Segmented.svelte';

  const preview: Card[] = ['CJ', 'HA', 'D10'];
  const blurb: Record<DeckId, () => string> = { french: m.set_blurb_french, german: m.set_blurb_german };
  const themeName: Record<ThemeId, () => string> = {
    standard: m.set_theme_standard,
    klassik: m.set_theme_klassik,
    nacht: m.set_theme_nacht,
    riso: m.set_theme_riso,
    kneipe: m.set_theme_kneipe,
    swiss: m.set_theme_swiss,
    neon: m.set_theme_neon,
    sorbet: m.set_theme_sorbet,
  };

  function saveLocale(locale: Locale) {
    api('PATCH /api/account', { locale }).catch(() => toasts.push('error', m.set_language_failed(), 7000));
  }
</script>

{#snippet language(where: string)}
  <div class="lang {where}">
    <div class="lang-head">
      <strong>{m.set_language()}</strong>
      <span lang={locale() === 'de' ? 'en' : 'de'}>{m.set_language_other()}</span>
    </div>
    <LanguageSwitch variant="full" signedIn onchange={saveLocale} />
  </div>
{/snippet}

{#snippet themes(where: string)}
  <div class="group {where}">
    <div class="legend-row">
      <strong class="legend">{m.set_theme()}</strong>
    </div>
    <div class="themes" role="group" aria-label={m.set_theme()}>
      {#each THEMES as id (id)}
        {@const on = settings.theme === id}
        <button type="button" class="theme" class:on aria-pressed={on} onclick={() => settings.set({ theme: id })}>
          <!-- drawn in the previewed theme's own colours: data-theme scopes its tokens to this element -->
          <span class="preview" data-theme={id} aria-hidden="true">
            <span class="felt"></span><span class="strip"></span><span class="me"></span><span class="bar"></span>
          </span>
          <span class="name">{themeName[id]()}</span>
          {#if on}<span class="check" aria-hidden="true">✓</span>{/if}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

<section class="settings">
  <PageHead title={m.set_title()} />

  {@render language('phone-only')}
  {@render themes('phone-only')}

  <div class="cols">
    <fieldset class="group">
      <div class="legend-row">
        <legend>{m.set_deck()}</legend>
      </div>
      <div class="decks">
        {#each Object.values(DECKS) as d (d.id)}
          <label class="deck" class:on={settings.deckId === d.id}>
            <input
              type="radio"
              class="sr-only"
              name="deck"
              value={d.id}
              checked={settings.deckId === d.id}
              onchange={() => settings.set({ deck: d.id })} />
            <span class="fan" aria-hidden="true">
              {#each preview as c, i (c)}
                <span class="slot" style="--i:{i}"><PlayingCard card={c} deck={d.id} size="xs" /></span>
              {/each}
            </span>
            <span class="meta">
              <strong>{d.id === 'french' ? m.set_deck_french() : m.set_deck_german()}</strong>
              <span>{blurb[d.id]()}</span>
            </span>
            {#if settings.deckId === d.id}<span class="check" aria-hidden="true">✓</span>{/if}
          </label>
        {/each}
      </div>
      <a class="all" href="#/deck">{m.set_all_cards()}</a>
      {@render language('desk-only')}
    </fieldset>

    <div class="col">
      {@render themes('desk-only')}
      <section class="group" aria-labelledby="s-play">
        <h2 id="s-play">{m.set_play()}</h2>
        <div class="panel list">
          <div class="opt">
            <span><strong>{m.set_high_card()}</strong></span>
            <div class="high">
              <Segmented
                label={m.set_high_card()}
                height={30}
                options={[
                  { value: 'left', label: m.set_high_card_left() },
                  { value: 'right', label: m.set_high_card_right() },
                ]}
                bind:value={() => settings.highCard, (v: HighCard) => settings.set({ highCard: v })} />
            </div>
          </div>
          <label class="opt">
            <span><strong>{m.set_highlight()}</strong></span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.highlightPlayable}
              onchange={(e) => settings.set({ highlightPlayable: e.currentTarget.checked })} />
          </label>
          <label class="opt">
            <span>
              <strong>{m.set_reduced()}</strong>
            </span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.reducedMotion}
              onchange={(e) => settings.set({ reducedMotion: e.currentTarget.checked })} />
          </label>
          <label class="opt">
            <span>
              <strong>{finePointer ? m.set_double_click() : m.set_double_tap()}</strong>
            </span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.doubleTap}
              onchange={(e) => settings.set({ doubleTap: e.currentTarget.checked })} />
          </label>
          <label class="opt">
            <span><strong>{m.set_turn_sound()}</strong></span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.turnSound}
              onchange={(e) => settings.set({ turnSound: e.currentTarget.checked })} />
          </label>
        </div>
      </section>
    </div>
  </div>
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: var(--sp-10);
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .lang {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
  }
  .lang :global(.switch-lang) {
    width: 340px;
  }
  .lang-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .lang-head strong {
    font-size: var(--fs-xl);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .lang-head span {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--muted2);
  }
  .phone-only {
    display: none;
  }
  .legend-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  legend,
  .legend,
  h2 {
    float: left;
    padding: 0;
    font-size: var(--fs-xl);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .decks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
  }
  .deck {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4) 20px 18px;
    border: var(--bw-thin) solid var(--line-soft);
    border-radius: var(--r-card);
    background: var(--surface);
    cursor: pointer;
  }
  .deck.on {
    border: 3px solid var(--ink);
    box-shadow: var(--sh-pop);
  }
  .deck:has(:focus-visible) {
    outline: 3px solid var(--focus);
    outline-offset: 4px;
  }
  .fan {
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .slot:nth-child(1) {
    transform: rotate(-8deg) translateX(10px);
  }
  .slot:nth-child(2) {
    z-index: 1;
  }
  .slot:nth-child(3) {
    transform: rotate(8deg) translateX(-10px);
  }
  .slot :global(.card) {
    --w: 66px;
  }
  .meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .meta strong {
    font-size: var(--fs-xl);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .meta span {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .check {
    position: absolute;
    right: 12px;
    top: 12px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: var(--bw-thin) solid var(--line);
    border-radius: 50%;
    background: var(--you);
    color: var(--onAccent);
    font-size: var(--fs-sm);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .themes {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
  }
  .theme {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    padding: 6px 6px 8px;
    border: var(--bw-thin) solid var(--line-soft);
    border-radius: calc(16px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    text-align: center;
    cursor: pointer;
    /* resolved here, in the active theme, before the preview swaps the tokens */
    --preview-r: calc(12px * var(--radius-scale));
  }
  .theme.on {
    border: 3px solid var(--ink);
    box-shadow: var(--sh-pop);
  }
  .theme .check {
    right: -6px;
    top: -6px;
    width: 24px;
    height: 24px;
    font-size: var(--fs-xs);
  }
  .preview {
    --h: 70px;
    position: relative;
    display: block;
    height: var(--h);
    overflow: hidden;
    border-radius: var(--preview-r);
    background: var(--table);
  }
  .preview > span {
    position: absolute;
  }
  .felt {
    left: 50%;
    top: calc(var(--h) * 0.11);
    width: calc(var(--h) * 0.61);
    aspect-ratio: 1;
    transform: translateX(-50%);
    border-radius: 50%;
    background: var(--felt);
  }
  .strip {
    left: 0;
    right: 0;
    bottom: 0;
    height: calc(var(--h) * 0.31);
    border-radius: calc(8px * var(--radius-scale)) calc(8px * var(--radius-scale)) 0 0;
    background: var(--paper);
  }
  .me {
    left: 10%;
    bottom: calc(var(--h) * 0.086);
    width: calc(var(--h) * 0.157);
    aspect-ratio: 1;
    border: 1.5px solid var(--line);
    border-radius: 50%;
    background: var(--you);
  }
  .bar {
    right: 10%;
    bottom: calc(var(--h) * 0.1);
    width: 42%;
    height: calc(var(--h) * 0.13);
    border-radius: calc(8px * var(--radius-scale));
    background: var(--fill);
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.875rem;
    font-weight: 800;
  }
  .all {
    align-self: flex-start;
    display: grid;
    place-items: center;
    height: 48px;
    padding: 0 22px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(24px * var(--radius-scale));
    background: var(--surface);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  .list {
    padding: 4px 20px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    box-sizing: border-box;
    height: 58px;
    padding: 0;
    cursor: pointer;
  }
  div.opt {
    cursor: default;
  }
  .high :global(.seg) {
    border-radius: calc(22px * var(--radius-scale));
  }
  .high :global(button) {
    padding: 0 18px;
  }
  .opt + .opt {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .opt span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt strong {
    font-size: var(--fs-lg);
    font-weight: 800;
  }
  .group > :global(.btn:last-child) {
    align-self: flex-start;
  }

  /* below desktop: one column, as in the phone design */
  @media (max-width: 1000px) {
    .desk-only {
      display: none;
    }
    .group.phone-only {
      display: flex;
    }
    /* phone: its own card at the top, the title with the other language's name below it */
    .lang.phone-only {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 0;
      padding: 10px 10px 10px 16px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(24px * var(--radius-scale));
      background: var(--surface);
    }
    .lang.phone-only .lang-head {
      flex-direction: column;
      gap: 0;
    }
    .lang.phone-only .lang-head strong {
      font-size: 1rem;
      font-weight: 800;
    }
    .lang.phone-only .lang-head span {
      font-size: 0.75rem;
      font-weight: 500;
    }
    .lang.phone-only :global(.switch-lang) {
      width: auto;
    }
    .settings {
      gap: 12px;
      max-width: 36rem;
    }
    .cols {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    .col {
      gap: 12px;
    }
    .decks {
      gap: 10px;
    }
    .themes {
      gap: 8px;
    }
    .preview {
      --h: 58px;
    }
    .name {
      font-size: var(--fs-xs);
    }
    .deck {
      gap: 10px;
      padding: 12px;
      border-radius: calc(22px * var(--radius-scale));
    }
    .slot :global(.card) {
      --w: 46px;
    }
    .meta strong {
      font-size: var(--fs-md);
    }
    .meta span {
      font-size: var(--fs-xs);
    }
    .check {
      right: 10px;
      top: 10px;
      width: 26px;
      height: 26px;
    }
    .all {
      align-self: stretch;
    }
    .group h2,
    .avatar {
      display: none;
    }
    .list {
      margin-top: 4px;
      padding: 4px 16px;
    }
    .opt {
      height: 60px;
    }
    .high :global(button) {
      padding: 0 14px;
      font-size: 0.875rem;
    }
    .opt strong {
      font-size: 1rem;
    }
  }
</style>
