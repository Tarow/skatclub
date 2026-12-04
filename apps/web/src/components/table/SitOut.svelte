<script lang="ts">
  import { m as msg } from '../../paraglide/messages.js';
  import Disc from '../Disc.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
</script>

{#each m.sittingOut as x (x.userId)}
  {@const you = x.userId === m.me.id}
  <div class="out">
    <Disc name={x.name} size={36} out />
    <span>
      {m.t.dealer === x.userId
        ? you
          ? msg.sitout_you_deal()
          : msg.sitout_deals({ name: x.name })
        : you
          ? msg.seat_you()
          : x.name}<br /><span class="sep">&nbsp;·&nbsp;</span>{you ? msg.sitout_you_out() : msg.sitout_out()}
    </span>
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
  .sep {
    display: var(--out-sep, none);
  }
  span {
    font-size: var(--fs-xs);
    text-align: center;
    color: var(--out-text, var(--tableMuted));
  }
</style>
