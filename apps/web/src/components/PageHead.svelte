<script lang="ts">
  import { m } from '../paraglide/messages.js';

  let { title }: { title: string } = $props();

  function goBack(e: MouseEvent) {
    // opened straight from a link or bookmark: there is no app screen to go back to
    if (history.length > 1) {
      e.preventDefault();
      history.back();
    }
  }
</script>

<div class="page-head">
  <a class="back" href="#/" onclick={goBack}>{m.nav_back()}</a>
  <h1 class="display">{title}</h1>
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
    min-width: 0;
    font-size: 2.5rem;
    line-height: 1;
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
