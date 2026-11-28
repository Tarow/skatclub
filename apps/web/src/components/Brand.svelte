<script lang="ts">
  import SuitIcon from './SuitIcon.svelte';
  import { settings } from '../lib/settings.svelte';
  let { href = '#/' }: { href?: string } = $props();
</script>

<a class="brand" {href} aria-label="Skatclub, zur Übersicht">
  <span class="mark" aria-hidden="true">
    <SuitIcon suit="C" deck={settings.deckId} size="0.62rem" color="var(--c-gold)" cut="var(--c-felt-900)" />
    <SuitIcon suit="S" deck={settings.deckId} size="0.62rem" color="var(--c-gold)" cut="var(--c-felt-900)" />
    <SuitIcon suit="H" deck={settings.deckId} size="0.62rem" color="var(--c-gold)" cut="var(--c-felt-900)" />
    <SuitIcon suit="D" deck={settings.deckId} size="0.62rem" color="var(--c-gold)" cut="var(--c-felt-900)" />
  </span>
  <span class="word">Skatclub</span>
</a>

<style>
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-3);
    text-decoration: none;
    color: var(--c-text);
  }
  .mark {
    display: grid;
    grid-template-columns: repeat(2, auto);
    place-content: center;
    gap: 2px;
    width: 2rem;
    height: 2rem;
    border-radius: var(--r-sm);
    background: var(--c-felt-900);
    box-shadow: inset 0 0 0 1px rgb(198 166 107 / 0.45);
  }
  .word {
    font-size: var(--fs-lg);
    font-weight: var(--fw-bold);
    letter-spacing: var(--tracking-tight);
  }
</style>
