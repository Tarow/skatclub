<script lang="ts" generics="P extends string">
  import { m as msg } from '../../paraglide/messages.js';

  let { phases, now, label }: { phases: readonly P[]; now: P | undefined; label: (p: P) => string } = $props();
  const at = $derived(Math.max(0, phases.indexOf(now as P)));
</script>

<div class="steps">
  <ol aria-label={msg.table_phases_label()} style="--n:{phases.length}; --at:{at}">
    {#each phases as p, i (p)}
      <li class:done={i < at} class:now={i === at} aria-current={i === at ? 'step' : undefined}>
        <span class="dot" aria-hidden="true">
          {#if i < at}
            <svg width="8" height="8" viewBox="0 0 10 10">
              <path
                d="M2 5.2l2 2 4-4.4"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round" />
            </svg>
          {/if}
        </span>
        <span class="name">{label(p)}</span>
      </li>
    {/each}
  </ol>
</div>

<style>
  .steps {
    --w: 84px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }
  ol {
    position: relative;
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* the line runs from the first to the last dot: dashed ahead, solid behind */
  ol::before,
  ol::after {
    content: '';
    position: absolute;
    left: calc(var(--w) / 2);
    top: 8px;
    height: 2px;
  }
  ol::before {
    width: calc(var(--w) * (var(--n) - 1));
    background: repeating-linear-gradient(90deg, var(--disabled) 0 4px, transparent 4px 8px);
  }
  ol::after {
    width: calc(var(--w) * var(--at));
    background: var(--fill);
  }
  li {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    width: var(--w);
  }
  .dot {
    display: grid;
    place-items: center;
    width: 12px;
    height: 12px;
    margin: 3px 0;
    border: var(--bw-thin) solid var(--disabled);
    border-radius: 50%;
    background: var(--paper);
    color: var(--onFill);
  }
  .done .dot {
    border: 0;
    background: var(--fill);
  }
  .now .dot {
    width: 18px;
    height: 18px;
    margin: 0;
    border: 0;
    background: var(--mark);
    box-shadow: 0 0 0 4px color-mix(in srgb, var(--mark) 18%, transparent);
  }
  .name {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
  .now .name {
    font-size: var(--fs-sm);
    font-weight: 800;
    color: var(--ink);
  }
</style>
