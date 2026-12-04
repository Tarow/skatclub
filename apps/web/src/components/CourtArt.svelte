<script lang="ts">
  import type { Suit } from '@skat/engine';
  import { COURTS, type CourtRank } from '../lib/courts';
  import { DECKS, type DeckId, suitTone } from '../lib/deck';
  import SuitGlyph from './SuitGlyph.svelte';

  let {
    deck,
    suit,
    rank,
  }: {
    deck: DeckId;
    suit: Suit;
    rank: CourtRank;
  } = $props();

  const uid = $props.id();
  const f = $derived(COURTS[deck][rank][suit]);
  const primary = $derived(DECKS[deck].suits[suit].color);
  const tone = $derived(suitTone(suit, deck));
  const french = $derived(deck === 'french');
</script>

<!--
  Double-headed figure in a 100×170 box: the upper half (y 0–85) is drawn once
  and repeated rotated about the centre, as on printed Skat cards.
-->
{#snippet sign(transform: string)}
  <SuitGlyph {suit} {deck} fill={primary} {tone} cut="var(--card-face)" {transform} />
{/snippet}

{#snippet half()}
  <g clip-path="url(#{uid}-half)" style="--p:{primary}; --s:{f.secondary}; --hair:{f.hairColor}">
    {#if f.head === 'coronet'}
      <path class="o" fill="var(--s)" d="M41 17C33 26 30 44 26 57H74C70 44 67 26 59 17Z" />
    {/if}
    {#if f.hair === 'short'}
      <path
        class="o hair"
        d="M39 38C37 24 42 18 50 18C58 18 63 24 61 38C61 42 59.5 44 58.5 44V33H41.5V44C40.5 44 39 42 39 38Z" />
    {:else if f.hair === 'curls'}
      <path
        class="o hair"
        d="M37.5 40C35 32 37 19 50 18C63 19 65 32 62.5 40C64 44 62 47 59.5 46C60 42 59 34 58 32H42C41 34 40 42 40.5 46C38 47 36 44 37.5 40Z" />
    {/if}

    <path class="o" fill="var(--p)" d="M8 86V71C8 59 20 53 36 51H64C80 53 92 59 92 71V86Z" />
    {#if f.split}
      <path class="o" fill="var(--s)" d="M50 51H64C80 53 92 59 92 71V86H50Z" />
    {:else}
      <path class="o" fill="var(--s)" d="M8 86V71C8 62 13 56.5 21 54L25 86Z" />
      <path class="o" fill="var(--s)" d="M92 86V71C92 62 87 56.5 79 54L75 86Z" />
      {#if f.collar !== 'square'}
        <rect class="o" x="46.5" y="55" width="7" height="31" fill="var(--court-gold)" />
        <g fill="var(--card-ink)">
          <circle cx="50" cy="66" r="0.9" />
          <circle cx="50" cy="73" r="0.9" />
          <circle cx="50" cy="80" r="0.9" />
        </g>
      {/if}
    {/if}

    {#if f.hair === 'long'}
      <path
        class="o hair"
        d="M39 30C38 20 44 17 50 17C56 17 62 20 61 30C62 40 66 50 70 56L60 58C59 52 59 44 58.5 38H41.5C41 44 41 52 40 58L30 56C34 50 38 40 39 30Z" />
    {/if}
    <rect class="o skin" x="45.5" y="40" width="9" height="12" />

    {#if f.collar === 'ermine'}
      <path class="o" fill="var(--card-face)" d="M28 53C38 62 62 62 72 53L76 58C64 69 36 69 24 58Z" />
      <g fill="var(--card-ink)">
        <path d="M33 60.5l1 2.4 1-2.4z" />
        <path d="M41 63.2l1 2.4 1-2.4z" />
        <path d="M49 64l1 2.4 1-2.4z" />
        <path d="M57 63.2l1 2.4 1-2.4z" />
        <path d="M65 60.5l1 2.4 1-2.4z" />
      </g>
    {:else if f.collar === 'ruff'}
      <ellipse class="o" cx="50" cy="52" rx="14" ry="4.4" fill="var(--card-face)" />
      <path
        class="line"
        d="M38.5 50.2l2 2.6M42.5 48.8l1.2 3.2M47 48.1l.6 3.4M53 48.1l-.6 3.4M57.5 48.8l-1.2 3.2M61.5 50.2l-2 2.6" />
    {:else}
      <path class="o skin" d="M40 51H60L57 61H43Z" />
      <path class="trim" d="M40 51L43 61H57L60 51" />
      <path class="trim thin" d="M43.5 53.5Q50 58 56.5 53.5" />
      <circle class="o" cx="50" cy="57.2" r="1.4" fill="var(--p)" />
    {/if}

    <ellipse class="o skin" cx="50" cy="32" rx="9" ry="11" />
    <g fill="var(--suit-herz)" opacity="0.2">
      <circle cx="44.6" cy="36.4" r="2.2" />
      <circle cx="55.4" cy="36.4" r="2.2" />
    </g>
    <g fill="var(--card-ink)">
      <ellipse cx="46" cy="31" rx="1.15" ry="0.8" />
      <ellipse cx="54" cy="31" rx="1.15" ry="0.8" />
    </g>
    <path class="line" d="M43.6 28.6Q46 27.4 48 28.4M52 28.4Q54 27.4 56.4 28.6M50.2 31.5Q49 35.6 50.9 36.2" />
    {#if f.beard === 'full'}
      <path
        class="o hair"
        d="M41 33C41 43 45 48.5 50 49C55 48.5 59 43 59 33C58 38 55.5 40.6 50 41C44.5 40.6 42 38 41 33Z" />
    {:else if f.beard === 'pointed'}
      <path
        class="o hair"
        d="M42 36C42.5 42 46 46 50 52C54 46 57.5 42 58 36C56 39.5 54 41 50 41.2C46 41 44 39.5 42 36Z" />
    {/if}
    {#if f.beard === 'none'}
      <path class="line" d="M47.8 39.2Q50 40.3 52.2 39.2" />
    {:else}
      <path
        class="o hair"
        d="M45.6 38.2C47.6 36.9 49.2 37.3 50 38.1C50.8 37.3 52.4 36.9 54.4 38.2C52.6 39.6 51 39.4 50 38.8C49 39.4 47.4 39.6 45.6 38.2Z" />
    {/if}

    {#if f.head === 'crown'}
      <path class="o gold" d="M39 21L38.5 9L44 15L50 6L56 15L61.5 9L61 21Z" />
      <rect class="o gold" x="38.5" y="18" width="23" height="4.5" />
      <g class="o" fill="var(--card-face)">
        <circle cx="38.5" cy="9" r="1.3" />
        <circle cx="50" cy="6" r="1.3" />
        <circle cx="61.5" cy="9" r="1.3" />
      </g>
      <g fill="var(--p)">
        <circle cx="44" cy="20.2" r="1.1" />
        <circle cx="50" cy="20.2" r="1.1" />
        <circle cx="56" cy="20.2" r="1.1" />
      </g>
    {:else if f.head === 'crown-arched'}
      <path class="o" fill="var(--p)" d="M38.5 18C38.5 6.5 61.5 6.5 61.5 18Z" />
      <path class="arch" d="M39.5 17.5C40 9.5 46.5 7.5 50 7.5C53.5 7.5 60 9.5 60.5 17.5M50 7.5V17.5" />
      <circle class="o gold" cx="50" cy="5" r="2.3" />
      <rect class="o gold" x="38" y="17" width="24" height="5" />
      <g fill="var(--card-face)">
        <circle cx="43.5" cy="19.5" r="1" />
        <circle cx="50" cy="19.5" r="1" />
        <circle cx="56.5" cy="19.5" r="1" />
      </g>
    {:else if f.head === 'coronet'}
      <path class="o gold" d="M41 21L41.5 14L45 17.5L50 12.5L55 17.5L58.5 14L59 21Z" />
      <rect class="o gold" x="41" y="18.5" width="18" height="3" />
      <circle class="o" cx="50" cy="12.5" r="1.2" fill="var(--card-face)" />
    {:else if f.head === 'cap'}
      <path class="o" fill="var(--p)" d="M38 21C37 12 44 9.5 51 10C58 10.5 63 14 62 21Z" />
      <path class="o" fill="var(--s)" d="M36 21.5C44 18.5 56 18.5 64 21.5L63.5 24C55 21.5 45 21.5 36.5 24Z" />
      <path class="o" fill="var(--card-face)" d="M43 13C37 7 29 3.5 19 2.5C25 6 31 11 39 16.5Z" />
      <path class="line" d="M41.5 14.5C35 9 28 5 19 2.5" />
    {:else if f.head === 'beret'}
      <path class="o" fill="var(--p)" d="M35 23C34 14 44 9 53 9.5C61 10 66 15 65 22C56 19 44 19.5 35 23Z" />
      <path class="o" fill="var(--s)" d="M35 23C44 19.5 56 19 65 22L65 24.5C56 21.5 44 22 35.5 25.5Z" />
      <circle class="o gold" cx="60" cy="15" r="1.6" />
    {:else if f.head === 'plume-hat'}
      <path class="o" fill="var(--card-face)" d="M45 13C42 5 34 1 24 1.5C30 4 36 9 41 15Z" />
      <path class="o" fill="var(--s)" d="M43 14C38 9 31 7.5 24 9C30 10 35 13 40 17Z" />
      <ellipse class="o" cx="50" cy="21" rx="19" ry="3.6" fill="var(--s)" />
      <path class="o" fill="var(--p)" d="M39.5 21C39.5 11.5 60.5 11.5 60.5 21Z" />
      <rect class="o gold" x="39.5" y="17.5" width="21" height="3" />
    {/if}

    {#if f.item !== 'none'}
      {#if f.item === 'scepter'}
        <rect class="o gold" x="74.8" y="16" width="2.4" height="70" />
        <circle class="o gold" cx="76" cy="13" r="3.3" />
        <path class="o gold" d="M76 4.5C74 7 74.5 9 76 9.8C77.5 9 78 7 76 4.5Z" />
      {:else if f.item === 'sword'}
        <path class="o" fill="var(--card-face)" d="M74.2 62V10L76 4.5L77.8 10V62Z" />
        <path class="line thin" d="M76 10V60" />
        <rect class="o gold" x="69" y="61.5" width="14" height="3" rx="1.2" />
        <rect class="o wood" x="74.8" y="64.5" width="2.4" height="10" />
        <circle class="o gold" cx="76" cy="76" r="1.8" />
      {:else if f.item === 'halberd'}
        <rect class="o wood" x="75" y="8" width="2" height="78" />
        <path class="o" fill="var(--card-face)" d="M77 14C84 13 88 17 88.5 23C84 21 80 21.5 77 23Z" />
        <path class="o" fill="var(--card-face)" d="M75 16L70 18.5L75 21Z" />
        <path class="o" fill="var(--card-face)" d="M76 2L77.6 9H74.4Z" />
      {:else if f.item === 'axe'}
        <rect class="o wood" x="75" y="22" width="2" height="64" />
        <path class="o" fill="var(--card-face)" d="M77 24C84 22 88 27 88 34C84 32 80 32.5 77 34Z" />
      {/if}
      <path class="o" fill="var(--s)" d="M66 86C67 78 70 73 73 71.5L80 70.5C81 76 80 82 78 86Z" />
      <ellipse class="o skin" cx="76" cy="70" rx="4" ry="3.4" />
    {/if}

    {#if f.held === 'orb'}
      <path class="o" fill="var(--s)" d="M34 86C33 79 30 74 27 72L20.5 72C19.5 77 20 82 22 86Z" />
      <circle class="o gold" cx="27" cy="62" r="5.2" />
      <path class="line thin" d="M21.8 62H32.2M27 56.8V62" />
      <path class="o gold" d="M26.3 56.8V52.2H27.7V56.8ZM25.2 53.5H28.8V54.7H25.2Z" />
      <ellipse class="o skin" cx="27" cy="69" rx="4" ry="3" />
    {:else if f.held === 'flower'}
      <path class="o" fill="var(--s)" d="M34 86C33 79 30 74 27 72L20.5 72C19.5 77 20 82 22 86Z" />
      <path class="stem" d="M28 69C28 63 29 58 31 52" />
      <path class="o" fill="var(--suit-gruen)" d="M28.5 62C25 60 24 58 24.5 56C27 57 28.5 59 28.5 62Z" />
      <g class="o" fill="var(--suit-herz)">
        <circle cx="31" cy="47.5" r="2" />
        <circle cx="33.9" cy="49.6" r="2" />
        <circle cx="32.8" cy="52.9" r="2" />
        <circle cx="29.2" cy="52.9" r="2" />
        <circle cx="28.1" cy="49.6" r="2" />
      </g>
      <circle class="o gold" cx="31" cy="50.5" r="1.3" />
      <ellipse class="o skin" cx="27.5" cy="69.5" rx="4" ry="3" />
    {/if}

    {#if f.sign === 'high'}
      <path class="o" fill="var(--s)" d="M70 58C72.5 46 71.5 36 71 28H82C83.5 37 86.5 48 88.5 61Z" />
      <ellipse class="o skin" cx="76.5" cy="25" rx="4.2" ry="3.4" />
      {@render sign('translate(66.5 1.5) scale(0.82)')}
    {:else if f.sign === 'low'}
      <path class="o" fill="var(--s)" d="M34 86C33 79 30 74 27 72L20.5 72C19.5 77 20 82 22 86Z" />
      <circle class="o" cx="25" cy="61" r="10.5" fill="var(--card-face)" />
      <circle cx="25" cy="61" r="8.6" fill="none" stroke="var(--court-gold)" stroke-width="0.8" />
      {@render sign('translate(18 54) scale(0.583)')}
      <ellipse class="o skin" cx="27" cy="71.5" rx="4" ry="3" />
    {/if}
  </g>
{/snippet}

<svg viewBox="0 0 100 170" aria-hidden="true">
  <defs>
    <clipPath id="{uid}-half"><rect width="100" height="85" /></clipPath>
  </defs>
  {@render half()}
  <g transform="rotate(180 50 85)">{@render half()}</g>
  {#if french}
    {@render sign('translate(4.5 4.5) scale(0.5)')}
    {@render sign('rotate(180 50 85) translate(4.5 4.5) scale(0.5)')}
    <line class="rule" x1="0" y1="85" x2="100" y2="85" />
    <rect class="frame" x="0.5" y="0.5" width="99" height="169" rx="2" />
    <rect class="frame inner" x="2.5" y="2.5" width="95" height="165" rx="1" />
  {:else}
    <rect class="o gold" x="-1" y="83.2" width="102" height="3.6" />
  {/if}
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .o {
    stroke: var(--card-ink);
    stroke-width: 1.1;
    stroke-linejoin: round;
  }
  .hair {
    fill: var(--hair);
  }
  .skin {
    fill: var(--court-skin);
  }
  .gold {
    fill: var(--court-gold);
  }
  .wood {
    fill: var(--court-wood);
  }
  .line {
    fill: none;
    stroke: var(--card-ink);
    stroke-width: 0.8;
    stroke-linecap: round;
  }
  .thin {
    stroke-width: 0.55;
  }
  .trim {
    fill: none;
    stroke: var(--court-gold-deep);
    stroke-width: 1.4;
    stroke-linejoin: round;
  }
  .arch {
    fill: none;
    stroke: var(--court-gold);
    stroke-width: 1.8;
  }
  .stem {
    fill: none;
    stroke: var(--suit-gruen);
    stroke-width: 1.3;
  }
  .rule {
    stroke: var(--card-ink);
    stroke-width: 0.9;
  }
  .frame {
    fill: none;
    stroke: var(--card-ink);
    stroke-width: 1;
  }
  .frame.inner {
    stroke: var(--court-gold-deep);
    stroke-width: 0.8;
  }
</style>
