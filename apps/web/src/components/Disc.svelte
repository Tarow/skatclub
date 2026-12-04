<script lang="ts">
  import { initial, type Tone } from '../lib/seats';

  let {
    name,
    tone = 'surface',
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

<span class="disc {tone}" class:turn class:winner class:out class:offline style="--size:{size}px" aria-hidden="true">
  {initial(name)}
</span>

<style>
  .disc {
    flex: none;
    display: grid;
    place-items: center;
    width: var(--size);
    height: var(--size);
    border-radius: 50%;
    border: max(1px, max(2px, calc(var(--size) * 0.05)) + var(--bw) - 2.5px) solid var(--line);
    font-size: calc(var(--size) * 0.42);
    font-weight: 900;
    font-family: var(--font-display);
    line-height: 1;
    color: var(--ink);
    transition: box-shadow var(--dur-ring) var(--ease-out);
  }
  .you {
    background: var(--you);
    color: var(--onAccent);
  }
  .seat2 {
    background: var(--seat2);
    color: var(--onAccent);
  }
  .surface {
    background: var(--surface);
  }
  .fill {
    background: var(--fill);
    color: var(--onFill);
    border-color: var(--disc-fill-edge, var(--line));
  }
  .turn {
    box-shadow: 0 0 0 5px var(--you);
  }
  .winner {
    box-shadow:
      0 0 0 5px var(--onTable),
      0 0 0 calc(5px + var(--bw)) var(--line);
  }
  .out {
    background: transparent;
    border: var(--bw) dashed var(--disc-out-edge, var(--muted));
    color: var(--disc-out-text, var(--muted));
    font-size: calc(var(--size) * 0.4);
    font-weight: 800;
  }
  .offline {
    opacity: 0.55;
  }
</style>
