<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { logout } from '../../lib/session';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Dialog from '../Dialog.svelte';
  import Disc from '../Disc.svelte';
  import ProfileMenu from '../ProfileMenu.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import ListeCard from './ListeCard.svelte';
  import RulesList from './RulesList.svelte';
  import type { TableModel } from './model';

  let {
    m,
    open = $bindable(false),
    rulesOpen = $bindable(false),
    leaveOpen = $bindable(false),
    onLastTrick,
  }: {
    m: TableModel;
    open?: boolean;
    /** also opened from the desktop profile menu */
    rulesOpen?: boolean;
    leaveOpen?: boolean;
    onLastTrick: () => void;
  } = $props();

  const t = $derived(m.t);
  const h = $derived(m.h);
  const rulesSummary = $derived(
    [t.settings.ramsch && 'Ramsch', t.settings.bock && 'Bock', t.settings.kontra && 'Kontra']
      .filter(Boolean)
      .join(', '),
  );
  let archiveOpen = $state(false);
  let profileOpen = $state(false);
</script>

<svelte:window onkeydown={(e) => open && e.key === 'Escape' && (open = false)} />

{#if open}
  <button
    class="scrim"
    aria-label={msg.close()}
    tabindex="-1"
    onclick={() => (open = false)}
    transition:fade={{ duration: motion(160) }}></button>
  <div
    class="sheet"
    role="dialog"
    aria-modal="true"
    aria-label={msg.tm_label()}
    transition:fly={{ y: 40, duration: motion(220) }}
    {@attach (el) => el.querySelector<HTMLElement>('a, button')?.focus()}>
    <span class="grip" aria-hidden="true"></span>
    <div class="title">
      <div>
        <strong>{t.name}</strong>
        {#if h}<span>{msg.table_game_no({ n: m.gameNo })}</span>{/if}
      </div>
    </div>

    <ListeCard {m} more />

    <div class="panel list">
      {#if h?.lastTrick}
        <button class="item" onclick={() => ((open = false), onLastTrick())}>
          <span>{msg.table_last_trick()}</span>
          <small>{m.lastTrickLine} ›</small>
        </button>
      {/if}
      <a class="item" href="#/table/{t.id}/auswertung">
        <span>{msg.tm_auswertung()}</span><small aria-hidden="true">›</small>
      </a>
      <button class="item" aria-haspopup="dialog" onclick={() => ((open = false), (rulesOpen = true))}>
        <span>{msg.wr_rules()}</span><small>{rulesSummary} ›</small>
      </button>
      {#if h && m.running && h.bid}
        <div class="item static">
          <span>{msg.tm_this_game()}</span><small>{msg.table_bid_at({ bid: h.bid })}</small>
        </div>
      {/if}
    </div>

    <div class="panel list">
      <button class="item" onclick={() => ((open = false), (profileOpen = true))}>
        <span class="me"><Disc name={m.me.displayName} tone="you" size={30} />{msg.tm_all_settings()}</span>
        <small aria-hidden="true">›</small>
      </button>
    </div>

    {#if m.isHost && !m.running}
      <button class="leave" onclick={() => (archiveOpen = true)}>{msg.tm_archive()}</button>
    {/if}
    <button class="leave" onclick={() => (leaveOpen = true)}>{msg.tm_leave()}</button>
  </div>
{/if}

<ProfileMenu me={m.me} trigger={false} sheet bind:open={profileOpen} onLogout={logout} />

<ArchiveDialog bind:open={archiveOpen} onDone={() => (open = false)} />

<Dialog bind:open={rulesOpen} title={msg.wr_rules()} sheet>
  <RulesList settings={t.settings} variant="sheet" />
</Dialog>

<Dialog bind:open={leaveOpen} title={msg.tm_leave_title()}>
  <p class="note">{msg.tm_leave_note()}</p>
  {#snippet footer()}
    <Button onclick={() => (leaveOpen = false)}>{msg.cancel()}</Button>
    <Button
      variant="primary"
      onclick={() => {
        leaveOpen = false;
        open = false;
        socket.send({ type: 'leave' });
      }}>
      {msg.leave_table()}
    </Button>
  {/snippet}
</Dialog>

<style>
  .scrim {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    border: 0;
    background: var(--scrim);
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: var(--z-modal);
    max-height: 92dvh;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 16px calc(env(safe-area-inset-bottom) + 12px);
    border-radius: var(--r-sheet) var(--r-sheet) 0 0;
    background: var(--paper);
    color: var(--ink);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .grip {
    width: 44px;
    height: 5px;
    margin: 0 auto;
    border-radius: calc(3px * var(--radius-scale));
    background: var(--line-soft);
  }
  .title {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    padding: 0 4px;
  }
  .title > div {
    min-width: 0;
  }
  .title strong,
  .title span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .title strong {
    font-size: var(--fs-xl);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .title > div > span {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .list {
    display: flex;
    flex-direction: column;
    padding: 0 16px;
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 48px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: 800;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .list > :global(* + *) {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .item.static {
    cursor: default;
  }
  .item small {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .me {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--muted);
  }
  .leave {
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: transparent;
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    cursor: pointer;
  }
</style>
