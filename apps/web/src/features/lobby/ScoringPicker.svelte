<script lang="ts">
  import { SCORING_MODE_IDS, type ScoringModeId } from '@skat/engine';
  import { directionHint, scoringDescription, scoringDirection, scoringName } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';

  /** one row per scoring mode, in the registry's order: a new mode is a new row */
  let { value = $bindable() }: { value: ScoringModeId } = $props();
</script>

<fieldset class="scoring-picker">
  <legend class="field-label">{m.new_scoring()}</legend>
  <div class="rows">
    {#each SCORING_MODE_IDS as id (id)}
      <label class:on={value === id}>
        <input type="radio" name="wertung" value={id} bind:group={value} />
        <span class="dot" aria-hidden="true"></span>
        <span class="text">
          <span class="top">
            <strong>{scoringName(id)}</strong>
            <span class="hint">{directionHint(scoringDirection(id))}</span>
          </span>
          <span class="desc">{scoringDescription(id)}</span>
        </span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin: 0 0 6px;
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 6px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(24px * var(--radius-scale));
    background: var(--surface);
  }
  label {
    --sub: var(--muted);
    position: relative;
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr);
    column-gap: 12px;
    align-items: center;
    min-height: 64px;
    padding: 11px 14px;
    border-radius: calc(18px * var(--radius-scale));
    color: var(--ink);
    cursor: pointer;
    transition:
      background var(--dur-ring),
      color var(--dur-ring);
  }
  label.on {
    /* the design's sub-text on a filled row: onFill toned towards the fill, in every theme */
    --sub: color-mix(in srgb, var(--onFill) 78%, var(--fill));
    background: var(--fill);
    color: var(--onFill);
  }
  label:has(input:focus-visible) {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
  /* the real radio lies over the drawn dot, so taps, Tab and the arrow keys stay native */
  input {
    position: absolute;
    left: 14px;
    top: calc(50% - 11px);
    width: 22px;
    height: 22px;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .dot {
    display: grid;
    place-items: center;
    width: 22px;
    height: 22px;
    border: 2px solid currentColor;
    border-radius: 50%;
  }
  .on .dot::after {
    content: '';
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: currentColor;
  }
  .text {
    display: flex;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
  }
  /* the hint sits right of the name and wraps under it when the row gets narrow */
  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    column-gap: 8px;
    row-gap: 2px;
  }
  strong {
    font-size: 1rem;
    line-height: 22px;
    font-weight: 800;
  }
  .hint {
    margin-left: auto;
    font-size: 0.75rem;
    line-height: 18px;
    font-weight: 600;
    color: var(--sub);
    white-space: nowrap;
  }
  .desc {
    font-size: 0.8125rem;
    line-height: 18px;
    font-weight: 500;
    color: var(--sub);
  }
</style>
