<script lang="ts">
  import { m } from '../../paraglide/messages.js';
</script>

<!-- outlined in the text colour, so it works on paper and on the table blue -->
<span class="pill">{m.guest_label()}</span>

<style>
  .pill {
    flex: none;
    display: inline-flex;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border: var(--bw-hair) solid currentColor;
    border-radius: calc(11px * var(--radius-scale));
    font-family: var(--font-body);
    font-size: var(--fs-xs);
    font-weight: 800;
    font-stretch: normal;
    line-height: 1;
  }
</style>
