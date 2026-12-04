<script lang="ts" generics="P extends string">
  import { m as msg } from '../../paraglide/messages.js';

  let {
    phases,
    now,
    label,
    mini = false,
  }: { phases: readonly P[]; now: P | undefined; label: (p: P) => string; mini?: boolean } = $props();
  const at = $derived(Math.max(0, phases.indexOf(now as P)));
</script>

<div class="steps" class:mini>
  <ol aria-label={msg.table_phases_label()} style="--n:{phases.length}; --at:{at}">
    {#each phases as p, i (p)}
      <li class:done={i < at} class:now={i === at} aria-current={i === at ? 'step' : undefined}>
        <span class="dot" aria-hidden="true">
          {#if i < at && !mini}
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
        <span class="name" class:sr-only={mini}>{label(p)}</span>
      </li>
    {/each}
  </ol>
  {#if mini}<span class="current" aria-hidden="true">{label(phases[at]!)}</span>{/if}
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
    background: repeating-linear-gradient(90deg, var(--c-disabled) 0 4px, transparent 4px 8px);
  }
  ol::after {
    width: calc(var(--w) * var(--at));
    background: var(--c-ink);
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
    border: 2px solid var(--c-disabled);
    border-radius: 50%;
    background: var(--c-cream);
    color: var(--c-white);
  }
  .done .dot {
    border: 0;
    background: var(--c-ink);
  }
  .now .dot {
    width: 18px;
    height: 18px;
    margin: 0;
    border: 0;
    background: var(--c-cobalt);
    box-shadow: 0 0 0 4px rgb(31 63 158 / 0.18);
  }
  .name {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--c-muted);
    white-space: nowrap;
  }
  .now .name {
    font-size: var(--fs-sm);
    font-weight: 800;
    color: var(--c-ink);
  }

  .mini {
    --w: 14px;
  }
  .mini ol::before,
  .mini ol::after {
    top: 50%;
  }
  .mini ol::before {
    background: repeating-linear-gradient(90deg, rgb(20 22 31 / 0.45) 0 2px, transparent 2px 4px);
  }
  .mini li {
    gap: 0;
  }
  .mini .dot {
    width: 8px;
    height: 8px;
    margin: 2px 0;
    border: 1.5px solid var(--c-ink);
  }
  .mini .done .dot {
    background: var(--c-ink);
  }
  .mini .now .dot {
    width: 12px;
    height: 12px;
    margin: 0;
    background: var(--c-ink);
    box-shadow: 0 0 0 3px rgb(20 22 31 / 0.22);
  }
  .current {
    font-size: var(--fs-sm);
    font-weight: 800;
  }
</style>
