<script lang="ts">
  import Disc from '../../components/ui/Disc.svelte';
  import type { TableModel } from './model';

  let { model }: { model: TableModel } = $props();
</script>

{#each model.sittingOut as x (x.userId)}
  <div class="out">
    <Disc name={x.name} size={36} out />
    <span>{x.name}</span>
  </div>
{/each}

<style>
  .out {
    display: flex;
    flex-direction: var(--out-dir, column);
    align-items: center;
    gap: 5px;
    padding: var(--out-pad, 0);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--out-bg, transparent);
    --disc-out-edge: var(--out-edge, var(--tableDash));
    --disc-out-text: var(--out-text, var(--tableMuted));
  }
  span {
    font-size: var(--fs-xs);
    text-align: center;
    color: var(--out-text, var(--tableMuted));
  }
</style>
