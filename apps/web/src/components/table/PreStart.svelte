<script lang="ts">
  import { scoringName } from '../../lib/scoring';
  import { socket } from '../../lib/socket.svelte';
  import { copyText } from '../../lib/toast.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Disc from '../Disc.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import type { TableModel } from './model';

  let { m, oninvite, copied }: { m: TableModel; oninvite: () => void; copied: boolean } = $props();

  type Slot = (typeof m.t.members)[number] | null;

  const t = $derived(m.t);
  const capacity = $derived(t.settings.seats ?? Math.max(3, t.members.length));
  // null is a free seat; you sit at the bottom, so you are not among them
  const slots = $derived<Slot[]>([
    ...t.members.filter((x) => x.userId !== m.me.id),
    ...Array<null>(Math.max(0, capacity - t.members.length)).fill(null),
  ]);
  // desktop: left, right, the rest across the top; phone: the same seats in one row from left to right
  const row = $derived([slots[0], ...slots.slice(2), slots[1]].filter((x) => x !== undefined));
  const canStart = $derived(t.members.filter((x) => x.active && x.online).length >= 3);
  const rules = $derived(
    [
      t.settings.ramsch && 'Ramsch',
      t.settings.bock && msg.rule_bock_rounds(),
      t.settings.kontra && 'Kontra & Re',
      scoringName(t.settings.scoringMode),
    ].filter(Boolean) as string[],
  );

  let codeCopied = $state(false);
  let archiveOpen = $state(false);
  async function copyCode() {
    if (!(await copyText(t.inviteCode))) return;
    codeCopied = true;
    setTimeout(() => (codeCopied = false), 1800);
  }
</script>

{#snippet seat(x: Slot, size: number)}
  {#if x}
    <Disc name={x.name} tone={m.toneOf(x.userId)} {size} offline={!x.online} />
    <span class="name">{x.name}</span>
  {:else}
    <span class="free" style="--size:{size}px" aria-hidden="true"></span>
    <span class="free-label">{msg.wr_free()}</span>
  {/if}
{/snippet}

<section class="stage" aria-label={msg.table_stage_label()}>
  <ul class="row">
    {#each row as x, i (x?.userId ?? `free-${i}`)}<li class="seat">{@render seat(x, 48)}</li>{/each}
  </ul>
  <div class="ring">
    <div class="circle">
      <span class="label">{msg.lobby_code()}</span>
      <strong class="code">{t.inviteCode}</strong>
      <span class="actions phone-only">
        <Button variant="light" size="sm" onclick={oninvite}>{copied ? msg.link_copied() : msg.wr_share()}</Button>
      </span>
      <span class="actions desk-only">
        <Button variant="light" size="sm" onclick={copyCode}>
          {codeCopied ? msg.wr_code_copied() : msg.wr_copy_code()}
        </Button>
        <button class="outline" onclick={oninvite}>{copied ? msg.link_copied() : msg.wr_share_link()}</button>
      </span>
    </div>
    {#if slots[0] !== undefined}<div class="at left">{@render seat(slots[0], 84)}</div>{/if}
    {#if slots[1] !== undefined}<div class="at right">{@render seat(slots[1], 84)}</div>{/if}
    {#if slots.length > 2}
      <div class="top">
        {#each slots.slice(2) as x, i (x?.userId ?? `free-${i}`)}<div class="pill">{@render seat(x, 36)}</div>{/each}
      </div>
    {/if}
    {#if m.myMember}
      <div class="me-chip">
        <Disc name={m.me.displayName} tone="you" size={30} />
        <span>{msg.seat_you()}</span>
      </div>
    {/if}
  </div>
</section>

<aside class="side">
  {#if rules.length}
    <section class="panel rules">
      <h2>{msg.wr_rules()}</h2>
      <div class="chips">
        {#each rules as r (r)}<span class="chip">{r}</span>{/each}
      </div>
    </section>
  {/if}
  <!-- the phone reaches these through the table menu -->
  {#if m.myMember}
    <div class="links">
      <button onclick={() => socket.send({ type: 'leave' })}>{msg.leave_table()}</button>
      {#if m.isHost}<button onclick={() => (archiveOpen = true)}>{msg.tm_archive()}</button>{/if}
    </div>
  {/if}
</aside>

<div class="start">
  {#if m.isHost}
    <Button variant="primary" size="lg" block disabled={!canStart} onclick={() => socket.send({ type: 'start' })}>
      {msg.wr_start()}
    </Button>
  {:else}
    <p>{msg.wr_waiting_start()}</p>
  {/if}
</div>

<ArchiveDialog bind:open={archiveOpen} />

<style>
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
    display: grid;
    place-items: center;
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
  .desk-only,
  .at,
  .top,
  .me-chip,
  .side {
    display: none;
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
  @media (min-width: 1024px) {
    .stage {
      display: grid;
      place-items: center;
      padding: 0 0 32px 28px;
    }
    .row,
    .phone-only {
      display: none;
    }
    .desk-only {
      display: flex;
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
    .rules {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 18px 20px;
    }
    h2 {
      font-size: var(--fs-lg);
      font-weight: 900;
      font-family: var(--font-display);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .links {
      display: flex;
      gap: 18px;
      padding: 0 4px;
    }
    .links button {
      border: 0;
      padding: 0;
      background: none;
      color: var(--muted);
      font: inherit;
      font-size: var(--fs-sm);
      font-weight: 700;
      text-decoration: underline;
      cursor: pointer;
    }
    .start {
      grid-area: hand;
      display: grid;
      place-items: center;
      min-height: 180px;
      padding: 0 28px;
      border-top: var(--bw) solid var(--line);
      border-radius: 0;
      background: var(--surface);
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
