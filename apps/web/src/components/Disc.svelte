<script lang="ts">
  import { initial, type Tone } from '../lib/seats';

  let {
    name,
    tone = 'white',
    size = 44,
    turn = false,
    winner = false,
    out = false,
    offline = false,
  }: {
    name: string;
    tone?: Tone;
    size?: number;
    /** yellow 5px ring: whose turn it is */
    turn?: boolean;
    /** white ring: took the trick */
    winner?: boolean;
    /** dashed: sits out this hand */
    out?: boolean;
    offline?: boolean;
  } = $props();
</script>

<span
  class="disc {tone}"
  class:turn
  class:winner
  class:out
  class:offline
  style="--size:{size}px"
  aria-hidden="true">{initial(name)}</span>

<style>
  .disc {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    border: max(2px, calc(var(--size) * 0.05)) solid var(--c-ink);
    font-size: calc(var(--size) * 0.42);
    font-weight: 900;
    line-height: 1;
    color: var(--c-ink);
    transition: box-shadow var(--dur-ring) var(--ease-out);
  }
  .you {
    background: var(--c-you);
  }
  .tomato {
    background: var(--c-tomato);
  }
  .white {
    background: var(--c-white);
  }
  .ink {
    background: var(--c-ink);
    color: var(--c-white);
    border-color: var(--disc-ink-edge, var(--c-ink));
  }
  .turn {
    box-shadow: 0 0 0 5px var(--c-you);
  }
  .winner {
    box-shadow:
      0 0 0 5px var(--c-white),
      0 0 0 7.5px var(--c-ink);
  }
  .out {
    background: transparent;
    border: var(--bw) dashed var(--disc-out-edge, var(--c-muted));
    color: var(--disc-out-text, var(--c-muted));
    font-size: calc(var(--size) * 0.4);
    font-weight: 800;
  }
  .offline {
    opacity: 0.55;
  }
</style>
