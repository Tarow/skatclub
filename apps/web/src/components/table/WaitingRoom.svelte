<script lang="ts">
  import { scoringName } from '../../lib/scoring';
  import { socket } from '../../lib/socket.svelte';
  import { copyText } from '../../lib/toast.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Disc from '../Disc.svelte';
  import TopBar from '../TopBar.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import type { TableModel } from './model';

  let { m, oninvite, copied }: { m: TableModel; oninvite: () => void; copied: boolean } = $props();

  const t = $derived(m.t);
  const present = $derived(t.members.filter((x) => x.active && x.online));
  const missing = $derived(Math.max(0, 3 - present.length));
  const capacity = $derived(t.settings.seats ?? Math.max(3, t.members.length));
  const freeSeats = $derived(Math.max(0, capacity - t.members.length));
  let codeCopied = $state(false);
  let archiveOpen = $state(false);
  async function copyCode() {
    if (!(await copyText(t.inviteCode))) return;
    codeCopied = true;
    setTimeout(() => (codeCopied = false), 1800);
  }
  const rules = $derived(
    [
      t.settings.ramsch && 'Ramsch',
      t.settings.bock && msg.rule_bock_rounds(),
      t.settings.kontra && 'Kontra & Re',
      scoringName(t.settings.scoringMode),
    ].filter(Boolean) as string[],
  );
  const note = $derived(
    missing
      ? msg.wr_missing({ n: missing })
      : !m.isHost
        ? msg.wr_host_starts({ name: m.nameOf(t.hostId) })
        : present.length > 3
          ? msg.wr_dealer_sits_out()
          : null,
  );
  const status = (x: (typeof t.members)[number]) =>
    !x.online
      ? msg.status_offline()
      : !x.active
        ? msg.status_on_break()
        : x.userId === t.hostId
          ? msg.role_host()
          : null;
</script>

<div class="room on-table">
  <TopBar me={m.me} tone="table" />
  <div class="body">
    <div class="top">
      <Button variant="light" size="sm" onclick={() => (location.hash = '#/')}>{msg.nav_back_tables()}</Button>
      <span>{msg.wr_title()}</span>
    </div>
    <div class="title">
      <h1>{t.name}</h1>
      <p>{msg.lobby_present_of({ n: t.members.length, min: capacity })}</p>
    </div>

    <div class="code">
      <div>
        <span>{msg.lobby_code()}</span>
        <strong>{t.inviteCode}</strong>
      </div>
      <span class="phone-only">
        <Button variant="light" size="sm" onclick={oninvite}>{copied ? msg.link_copied() : msg.wr_share()}</Button>
      </span>
      <span class="desk-only actions">
        <Button variant="light" size="sm" onclick={copyCode}>
          {codeCopied ? msg.wr_code_copied() : msg.wr_copy_code()}
        </Button>
        <button class="outline" onclick={oninvite}>{copied ? msg.link_copied() : msg.wr_share_link()}</button>
      </span>
    </div>

    <ul class="members">
      {#each t.members as x (x.userId)}
        <li class:away={!x.online || !x.active}>
          <Disc name={x.name} tone={m.toneOf(x.userId)} size={44} />
          <span class="who">
            <strong>{x.userId === m.me.id ? msg.name_you({ name: x.name }) : x.name}</strong>
            {#if status(x)}<span>{status(x)}</span>{/if}
          </span>
          <span class="ready">{x.online && x.active ? msg.wr_ready() : msg.wr_not_ready()}</span>
        </li>
      {/each}
      {#each Array(freeSeats) as _, i (i)}
        <li class="free"><span class="ph" aria-hidden="true"></span><span>{msg.wr_free_seat()}</span></li>
      {/each}
    </ul>

    {#if rules.length}
      <ul class="rules" aria-label={msg.wr_rules()}>
        {#each rules as r (r)}<li>{r}</li>{/each}
      </ul>
    {/if}

    <div class="sheet">
      {#if note}<p>{note}</p>{/if}
      <div class="row" class:single={!m.isHost}>
        {#if m.myMember}
          <Button size="lg" onclick={() => socket.send({ type: 'setActive', active: !m.myMember!.active })}>
            {m.myMember.active ? msg.take_break() : msg.wr_join_in()}
          </Button>
        {/if}
        {#if m.isHost}
          <Button variant="primary" size="lg" disabled={missing > 0} onclick={() => socket.send({ type: 'start' })}>
            {msg.wr_start()}
          </Button>
        {/if}
      </div>
      <button class="leave" onclick={() => socket.send({ type: 'leave' })}>{msg.leave_table()}</button>
      {#if m.isHost}
        <button class="leave" onclick={() => (archiveOpen = true)}>{msg.tm_archive()}</button>
      {/if}
    </div>
  </div>
</div>

<ArchiveDialog bind:open={archiveOpen} />

<style>
  .room {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--table);
    color: var(--onTable);
  }
  .body {
    flex: 1;
    display: flex;
    flex-direction: column;
    width: min(100%, 40rem);
    margin-inline: auto;
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(env(safe-area-inset-top) + 10px) 16px 0;
  }
  .top > span {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .title {
    padding: 14px 18px 0;
  }
  h1 {
    font-size: 2rem;

    font-family: var(--font-display);
    font-stretch: 115%;
    overflow-wrap: anywhere;
  }
  .title p {
    margin-top: 6px;
    font-size: 0.875rem;
    color: var(--tableMuted);
  }
  .code {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 16px 16px 0;
    padding: 14px 16px;
    border-radius: var(--r-card);
    background: var(--felt);
  }
  .code div > span {
    display: block;
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .code strong {
    font-size: var(--fs-2xl);
    font-weight: 900;
    font-family: var(--font-display);
    letter-spacing: 0.06em;
  }
  .desk-only {
    display: none;
  }
  .actions {
    gap: 8px;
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
  .members {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;
    padding: 0 16px;
    list-style: none;
  }
  .members li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
  }
  .members li.away {
    opacity: 0.7;
  }
  .who {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .who strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .who span {
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .ready {
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .away .ready {
    font-weight: 700;
    color: var(--muted);
  }
  .members li.free {
    background: transparent;
    border: var(--bw) dashed var(--tableDash);
    color: var(--tableMuted);
    font-size: var(--fs-md);
    font-weight: 700;
  }
  .ph {
    width: 44px;
    height: 44px;
    border: var(--bw) dashed var(--tableDash);
    border-radius: 50%;
  }
  .rules {
    display: flex;
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 6px;
    margin-top: 14px;
    padding: 0 16px;
    list-style: none;
  }
  .members,
  .rules {
    margin-bottom: var(--sp-6);
  }
  .members:has(+ .rules) {
    margin-bottom: 0;
  }
  .rules li {
    padding: 4px 10px;
    border: var(--bw-thin) solid var(--onTable);
    border-radius: var(--r-chip);
    font-size: var(--fs-sm);
    font-weight: 700;
  }
  .sheet {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: auto;
    padding: 16px 16px calc(env(safe-area-inset-bottom) + 12px);
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--paper);
    color: var(--ink);
  }
  .sheet p {
    text-align: center;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1.6fr;
    gap: 10px;
  }
  .row.single {
    grid-template-columns: 1fr;
  }
  .leave {
    border: 0;
    background: none;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
    text-decoration: underline;
    cursor: pointer;
  }

  /* desktop: members on the left, invite and start on a 400px side column */
  @media (min-width: 761px) {
    .body {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 400px;
      grid-template-rows: auto auto auto auto 1fr;
      grid-template-areas:
        'top top'
        'title code'
        'members code'
        'rules code'
        '. sheet';
      column-gap: 36px;
      width: 100%;
      max-width: 80rem;
      padding: 4px var(--sp-7) var(--sp-7);
    }
    .top {
      grid-area: top;
      justify-content: flex-start;
      gap: 14px;
      padding: 0 0 18px;
    }
    .top > span {
      font-size: 0.875rem;
    }
    .title {
      grid-area: title;
      padding: 0 0 18px;
    }
    h1 {
      font-size: 3.25rem;

      font-family: var(--font-display);
    }
    .title p {
      margin-top: 8px;
      font-size: 1rem;
    }
    .code {
      grid-area: code;
      align-self: start;
      flex-direction: column;
      align-items: flex-start;
      margin: 0;
      padding: 22px 20px 20px;
    }
    .code strong {
      font-size: 2.25rem;

      font-family: var(--font-display);
    }
    .phone-only {
      display: none;
    }
    .desk-only {
      display: flex;
    }
    .members {
      grid-area: members;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 0;
      padding: 0;
    }
    .members li {
      gap: 14px;
      padding: 16px 18px;
      border-radius: var(--r-card);
    }
    /* Disc sets its size inline, so the larger desktop disc needs !important */
    .members :global(.disc) {
      --size: 60px !important;
    }
    .ph {
      width: 60px;
      height: 60px;
    }
    .who strong {
      font-size: 1.125rem;
    }
    .who span {
      font-size: var(--fs-sm);
    }
    .ready {
      font-size: 0.875rem;
    }
    .rules {
      grid-area: rules;
      margin: 0;
      padding: 18px 0 0;
    }
    .sheet {
      grid-area: sheet;
      align-self: end;
      margin: 0;
      padding: 20px;
      border-radius: var(--r-card);
    }
  }
</style>
