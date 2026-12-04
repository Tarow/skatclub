<script lang="ts">
  import type { Snippet } from 'svelte';
  import { m } from '../paraglide/messages.js';

  let {
    title,
    href,
    back,
    children,
  }: {
    title: string;
    /** where the back link goes; without it the link returns to the previous screen */
    href?: string;
    back?: string;
    children?: Snippet;
  } = $props();

  function goBack(e: MouseEvent) {
    // opened straight from a link or bookmark: there is no app screen to go back to
    if (history.length > 1) {
      e.preventDefault();
      history.back();
    }
  }
</script>

<div class="page-head">
  {#if href}
    <a class="back" {href}>{back}</a>
  {:else}
    <a class="back" href="#/" onclick={goBack}>{back ?? m.nav_back()}</a>
  {/if}
  <h1 class="display">{title}</h1>
  {#if children}<div class="extra">{@render children()}</div>{/if}
</div>

<style>
  .page-head {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    min-width: 0;
  }
  .back {
    flex: none;
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 16px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 22px;
    background: var(--c-white);
    color: var(--c-ink);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    min-width: 0;
    font-size: 2.5rem;
    line-height: 1;
  }
  .extra {
    margin-left: auto;
  }
  @media (max-width: 760px) {
    .page-head {
      flex-wrap: wrap;
      gap: 12px var(--sp-3);
    }
    h1 {
      flex: 1 0 100%;
      order: 1;
      padding: 0 2px;
      font-size: var(--fs-3xl);
    }
  }
</style>
