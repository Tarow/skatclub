<script lang="ts">
  let { href = '#/', size = 30 }: { href?: string; size?: number } = $props();
</script>

<a class="brand" {href} aria-label="Skatclub, zur Übersicht" style="--s:{size}px">
  <span class="mark" aria-hidden="true"></span>
  <span class="word">Skatclub</span>
</a>

<style>
  .brand {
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
    background: var(--brand-disc, var(--c-cobalt));
    box-shadow: calc(var(--s) * 0.4) 0 0 calc(var(--s) * -0.07) var(--c-you);
  }
  .word {
    font-size: calc(var(--s) * 0.73);
    font-weight: 900;
    font-stretch: var(--wdth-display);
  }
</style>
