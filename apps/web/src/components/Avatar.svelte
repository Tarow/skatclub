<script lang="ts">
  let {
    name,
    id,
    size = '2.5rem',
    active = false,
    offline = false,
  }: { name: string; id: number; size?: string; active?: boolean; offline?: boolean } = $props();

  // muted, club-like tones that sit well on both the felt and the dark surfaces
  const TONES = ['#5b7a8c', '#8a6a8f', '#a3694f', '#5f8a63', '#9a7d45', '#64709e', '#8f5a66', '#4f8582'];
  const bg = $derived(TONES[id % TONES.length]);
  const initials = $derived(name.slice(0, 2).toUpperCase());
</script>

<span class="avatar" class:active class:offline style="--size:{size}; --bg:{bg}" aria-hidden="true">
  <span class="ini">{initials}</span>
  {#if offline}<span class="status"></span>{/if}
</span>

<style>
  .avatar {
    position: relative;
    flex: none;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    background: var(--bg);
    color: rgb(255 255 255 / 0.95);
    font-weight: var(--fw-bold);
    font-size: calc(var(--size) * 0.36);
    letter-spacing: 0.02em;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
    transition:
      box-shadow var(--dur-3) var(--ease-out),
      filter var(--dur-3);
  }
  .active {
    box-shadow:
      inset 0 0 0 1px rgb(255 255 255 / 0.14),
      0 0 0 2px var(--c-felt-900),
      0 0 0 3.5px var(--c-gold);
  }
  .active::after {
    content: '';
    position: absolute;
    inset: -7px;
    border-radius: 50%;
    border: 1.5px solid var(--c-gold);
    opacity: 0;
    animation: ripple 2.2s var(--ease-out) infinite;
  }
  @keyframes ripple {
    0% {
      opacity: 0.55;
      transform: scale(0.92);
    }
    100% {
      opacity: 0;
      transform: scale(1.25);
    }
  }
  .offline .ini {
    opacity: 0.5;
  }
  .offline {
    filter: grayscale(0.9);
  }
  .status {
    position: absolute;
    right: -1px;
    bottom: -1px;
    width: 30%;
    height: 30%;
    border-radius: 50%;
    background: var(--c-danger);
    box-shadow: 0 0 0 2px var(--c-bg);
  }
</style>
