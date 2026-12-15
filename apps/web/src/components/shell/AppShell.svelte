<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Me } from '../../lib/api';
  import TopBar from './TopBar.svelte';

  let { me, children }: { me: Me; children: Snippet } = $props();
</script>

<div class="shell">
  <TopBar {me} />

  <main>
    {@render children()}
  </main>
</div>

<style>
  @import '../../styles/breakpoints.css';

  .shell {
    min-height: 100dvh;
    display: grid;
    grid-template-rows: auto 1fr;
  }
  main {
    width: 100%;
    max-width: 80rem;
    margin: 0 auto;
    padding: var(--sp-1) var(--sp-7) var(--sp-10);
  }

  @media (--phone) {
    .shell {
      grid-template-rows: 1fr;
    }
    main {
      display: flex;
      flex-direction: column;
      padding: calc(env(safe-area-inset-top) + var(--sp-4)) var(--sp-4) var(--sp-4);
    }
  }
</style>
