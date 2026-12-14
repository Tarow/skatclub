<script lang="ts" generics="T extends string">
  let {
    value = $bindable(),
    options,
    label,
    height = 44,
  }: { value: T; options: { value: T; label: string }[]; label: string; height?: number } = $props();
</script>

<div class="seg" role="radiogroup" aria-label={label} style="--h:{height}px; --n:{options.length}">
  {#each options as o (o.value)}
    <button
      type="button"
      role="radio"
      aria-checked={value === o.value}
      class:on={value === o.value}
      onclick={() => (value = o.value)}>
      {o.label}
    </button>
  {/each}
</div>

<style>
  .seg {
    display: grid;
    grid-template-columns: repeat(var(--n), 1fr);
    padding: 4px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-pill);
    background: var(--surface);
  }
  button {
    height: var(--h);
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    cursor: pointer;
    transition:
      background var(--dur-ring),
      color var(--dur-ring);
  }
  button.on {
    background: var(--fill);
    color: var(--onFill);
  }
</style>
