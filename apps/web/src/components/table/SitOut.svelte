<script lang="ts">
  import Disc from '../Disc.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
</script>

{#each m.sittingOut as x (x.userId)}
  <div class="out">
    <Disc name={x.name} size={36} out />
    <span>{x.userId === m.me.id ? 'Du' : x.name}{m.t.dealer === x.userId ? ' gibt' : ''}<br />setzt aus</span>
  </div>
{/each}

<style>
  .out {
    display: flex;
    flex-direction: var(--out-dir, column);
    align-items: center;
    gap: 5px;
    padding: var(--out-pad, 0);
    border-radius: 22px;
    background: var(--out-bg, transparent);
    --disc-out-edge: var(--out-edge, var(--c-on-cobalt-line));
    --disc-out-text: var(--out-text, var(--c-on-cobalt-2));
  }
  span {
    font-size: var(--fs-xs);
    text-align: center;
    color: var(--out-text, var(--c-on-cobalt-2));
  }
</style>
