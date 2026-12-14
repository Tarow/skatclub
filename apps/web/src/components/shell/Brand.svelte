<script lang="ts">
  import { links } from '../../lib/routes';
  import { m } from '../../paraglide/messages.js';
</script>

<a class="brand" href={links.lobby} aria-label={m.brand_home()}>
  <span class="mark" aria-hidden="true"></span>
  <span class="word">Skatclub</span>
</a>

<style>
  .brand {
    --s: 30px;
    display: inline-flex;
    align-items: center;
    gap: calc(var(--s) * 0.75);
    text-decoration: none;
    color: inherit;
  }
  .mark {
    width: var(--s);
    height: var(--s);
    border-radius: 50%;
    background: var(--brand-disc, var(--brand-blue));
    box-shadow: calc(var(--s) * 0.4) 0 0 calc(var(--s) * -0.07) var(--brand-yellow);
  }
  .word {
    font-size: calc(var(--s) * 0.73);
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: var(--wdth-display);
  }
</style>
