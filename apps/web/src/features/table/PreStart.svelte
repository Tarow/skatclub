<script lang="ts">
  import { PLAYERS } from '@skat/engine';
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import type { TableModel } from './model';
  import RulesList from './RulesList.svelte';
  import { BOT_LEVEL_NAME } from '../../lib/bots';

  let { model, oninvite, copied }: { model: TableModel; oninvite: () => void; copied: boolean } = $props();

  type Slot = (typeof model.t.members)[number] | null;

  const t = $derived(model.t);
  // null is a free seat; you sit at the bottom, so you are not among them
  const slots = $derived<Slot[]>([
    ...t.members.filter((x) => x.userId !== model.me.id),
    ...Array<null>(Math.max(0, model.capacity - t.members.length)).fill(null),
  ]);
  // desktop: left, right, the rest across the top; phone: the same seats in one row from left to right
  const row = $derived([slots[0], ...slots.slice(2), slots[1]].filter((x) => x !== undefined));
  const canStart = $derived(t.members.filter((x) => x.active && x.online).length >= PLAYERS);

  let rulesOpen = $state(false);
</script>

{#snippet seat(x: Slot, size: number)}
  {#if x}
    <Disc name={x.name} tone={model.toneOf(x.userId)} {size} offline={!x.online} />
    <span class="name">{x.name}</span>
  {:else}
    <span class="free" style="--size:{size}px" aria-hidden="true"></span>
    <span class="free-label">{m.wr_free()}</span>
  {/if}
{/snippet}

<section class="stage" aria-label={m.table_stage_label()}>
  <ul class="row">
    {#each row as x, i (x?.userId ?? `free-${i}`)}<li class="seat">{@render seat(x, 48)}</li>{/each}
  </ul>
  <div class="ring">
    <div class="circle">
      {#if model.training}
        <span class="label">{m.new_default_training()}</span>
        <strong class="code">{BOT_LEVEL_NAME[model.training]()}</strong>
      {:else}
        <span class="label">{m.lobby_code()}</span>
        <strong class="code">{t.inviteCode}</strong>
        <span class="actions">
          <Button variant="light" size="sm" onclick={oninvite}>{copied ? m.link_copied() : m.wr_share_link()}</Button>
        </span>
      {/if}
    </div>
    <button class="outline rules-btn phone-only" aria-haspopup="dialog" onclick={() => (rulesOpen = true)}>
      {m.wr_rules()} ›
    </button>
    {#if slots[0] !== undefined}<div class="at left">{@render seat(slots[0], 84)}</div>{/if}
    {#if slots[1] !== undefined}<div class="at right">{@render seat(slots[1], 84)}</div>{/if}
    {#if slots.length > 2}
      <div class="top">
        {#each slots.slice(2) as x, i (x?.userId ?? `free-${i}`)}<div class="pill">{@render seat(x, 36)}</div>{/each}
      </div>
    {/if}
    {#if model.myMember}
      <div class="me-chip">
        <Disc name={model.me.displayName} tone="you" size={30} />
        <span>{m.seat_you()}</span>
      </div>
    {/if}
  </div>
  {#if model.myMember}
    <div class="me-seat seat">
      <Disc name={model.me.displayName} tone="you" size={48} />
      <span class="name">{m.seat_you()}</span>
    </div>
  {/if}
</section>

<aside class="side">
  <RulesList settings={t.settings} />
</aside>

<div class="start">
  {#if model.isHost}
    <Button variant="primary" size="lg" block disabled={!canStart} onclick={() => socket.send({ type: 'start' })}>
      {m.wr_start()}
    </Button>
  {:else}
    <p>{m.wr_waiting_start()}</p>
  {/if}
</div>

<Dialog bind:open={rulesOpen} title={m.wr_rules()} sheet>
  <RulesList settings={t.settings} variant="sheet" />
</Dialog>

<style>
  @import '../../styles/breakpoints.css';

  /* ---------- phone (default): a row of seats over the felt, the start in the bottom sheet ---------- */
  .stage {
    grid-area: stage;
    display: flex;
    flex-direction: column;
    min-height: 0;
  }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin: 0;
    padding: 14px 28px 0;
    list-style: none;
  }
  .seat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .seat .name {
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .free {
    display: block;
    flex: none;
    width: var(--size);
    height: var(--size);
    border: 2.5px dashed var(--tableDash);
    border-radius: 50%;
  }
  .free-label {
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--tableMuted);
  }
  .ring {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 20px;
    padding: 18px 0;
  }
  .circle {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: min(250px, 66vw);
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--felt);
    color: var(--onTable);
    text-align: center;
  }
  .label {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .code {
    font-size: 1.625rem;
    font-weight: 900;
    font-family: var(--font-display);
    letter-spacing: 0.06em;
    font-variant-numeric: tabular-nums;
  }
  .actions {
    display: flex;
    gap: 8px;
  }
  .at,
  .top,
  .me-chip,
  .side {
    display: none;
  }
  .me-seat {
    padding-bottom: 14px;
  }
  .outline {
    height: var(--tap);
    padding: 0 18px;
    border: var(--bw-thin) solid var(--onTable);
    border-radius: calc(22px * var(--radius-scale));
    background: transparent;
    color: var(--onTable);
    font-size: 0.875rem;
    font-weight: 800;
    cursor: pointer;
  }
  .rules-btn {
    border-color: var(--tableMuted);
    font-weight: 700;
  }
  .start {
    grid-area: sheet;
    display: grid;
    align-items: center;
    min-height: 56px;
    padding: 16px 16px calc(env(safe-area-inset-bottom) + 8px);
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--paper);
    color: var(--ink);
    --card-focus: var(--ink);
  }
  .start :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .start p {
    min-height: var(--btn-h-lg);
    display: grid;
    place-items: center;
    font-size: var(--fs-md);
    font-weight: 700;
    color: var(--muted);
  }

  /* ---------- desktop: seats around the table, rules beside it, the start in the hand bar ---------- */
  @media (--desktop) {
    .stage {
      display: grid;
      place-items: center;
      padding: 0 0 32px 28px;
    }
    .row,
    .me-seat,
    .phone-only {
      display: none;
    }
    .ring {
      position: relative;
      flex: none;
      display: block;
      width: min(440px, 56vh);
      aspect-ratio: 1;
      padding: 0;
    }
    .circle {
      width: 100%;
      height: 100%;
      gap: 12px;
      background: var(--table);
    }
    .label {
      font-size: 0.875rem;
    }
    .code {
      font-size: 2.5rem;
    }
    .at {
      position: absolute;
      top: 32%;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .left {
      left: -56px;
    }
    .right {
      right: -56px;
    }
    .at :global(.disc) {
      border-width: 3px;
    }
    .at .name,
    .at .free-label {
      padding: 2px 8px;
      border-radius: calc(10px * var(--radius-scale));
      background: var(--paper);
      color: var(--ink);
      font-size: 0.9375rem;
      font-weight: 800;
    }
    .at .free-label {
      color: var(--muted);
      font-weight: 600;
    }
    .top {
      position: absolute;
      left: 50%;
      top: -22px;
      transform: translateX(-50%);
      display: flex;
      gap: 8px;
    }
    .pill {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 4px 12px 4px 4px;
      border-radius: calc(22px * var(--radius-scale));
      background: var(--paper);
      color: var(--ink);
      white-space: nowrap;
    }
    .pill .name,
    .pill .free-label {
      font-size: 0.875rem;
      font-weight: 700;
    }
    .pill .free-label {
      font-weight: 600;
      color: var(--muted);
    }
    .ring .free {
      border-color: var(--muted);
    }
    .me-chip {
      position: absolute;
      left: 50%;
      bottom: 18px;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 5px 14px 5px 5px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(24px * var(--radius-scale));
      background: var(--surface);
      color: var(--ink);
      font-size: 0.875rem;
      font-weight: 800;
      white-space: nowrap;
    }
    .side {
      grid-area: side;
      display: flex;
      flex-direction: column;
      gap: 14px;
      padding: 10px 28px 16px 0;
    }
    .start {
      grid-area: hand;
      display: grid;
      place-items: center;
      min-height: 180px;
      padding: 0 28px;
      border-radius: 0;
      background: var(--paper);
    }
    .start :global(.btn) {
      width: 360px;
      height: 64px;
      border-radius: calc(32px * var(--radius-scale));
      font-size: 1.125rem;
    }
    .start p {
      font-size: var(--fs-lg);
    }
  }
</style>
