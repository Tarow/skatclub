<script lang="ts">
  import type { Snippet } from 'svelte';

  /** the card frame with its 22px title row; gap is the space between the title row and the content */
  let {
    title,
    caption,
    gap = 8,
    class: cls = '',
    children,
  }: { title: string; caption?: string; gap?: number; class?: string; children: Snippet } = $props();
  const id = $props.id();
</script>

<section class="panel card {cls}" style="--gap:{gap}px" aria-labelledby={id}>
  <div class="head">
    <h2 {id}>{title}</h2>
    {#if caption}<span class="v">{caption}</span>{/if}
  </div>
  {@render children()}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--gap);
    min-width: 0;
    padding: 16px 18px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    height: 22px;
  }
  h2 {
    font-size: 1rem;
    font-weight: 900;
    font-stretch: 100%;
    white-space: nowrap;
  }
  .head span {
    overflow: hidden;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
    text-overflow: ellipsis;
  }
</style>
