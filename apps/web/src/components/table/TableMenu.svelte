<script lang="ts">
  import { links } from '../../lib/routes';
  import { fade, fly } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { logout } from '../../lib/session';
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Dialog from '../Dialog.svelte';
  import Disc from '../Disc.svelte';
  import GuestPill from '../GuestPill.svelte';
  import { moveMenuFocus, profileItems } from '../ProfileMenu.svelte';
  import ArchiveDialog from './ArchiveDialog.svelte';
  import ScoreSheetCard from './ScoreSheetCard.svelte';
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
  const items = $derived(profileItems(m.me));
  let archiveOpen = $state(false);
  let sheet = $state<HTMLElement>();

  function onKey(e: KeyboardEvent) {
    if (!open || rulesOpen || leaveOpen || archiveOpen) return;
    if (e.key === 'Escape') open = false;
    moveMenuFocus(sheet, e);
  }
</script>

<svelte:window onkeydown={onKey} />

{#if open}
  <button
    class="scrim"
    aria-label={msg.close()}
    tabindex="-1"
    onclick={() => (open = false)}
    transition:fade={{ duration: motion(160) }}></button>
  <div
    class="sheet"
    role="menu"
    aria-label={msg.tm_label()}
    bind:this={sheet}
    transition:fly={{ y: 40, duration: motion(220) }}
    {@attach (el) => el.querySelector<HTMLElement>('[role="menuitem"]')?.focus()}>
    <span class="grip" aria-hidden="true"></span>
    <div class="title">
      <strong>{t.name}</strong>
      {#if h}<span>{msg.table_game_no({ n: m.gameNo })}</span>{/if}
    </div>

    <ScoreSheetCard {m} more role="menuitem" />

    <div class="panel list">
      {#if h?.lastTrick}
        <button class="item" role="menuitem" onclick={() => ((open = false), onLastTrick())}>
          <span>{msg.table_last_trick()}</span>
          <small>{m.lastTrickLine} ›</small>
        </button>
      {/if}
      <a class="item" role="menuitem" href={links.evaluation(t.id)}>
        <span>{msg.tm_evaluation()}</span><small aria-hidden="true">›</small>
      </a>
      <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => ((open = false), (rulesOpen = true))}>
        <span>{msg.wr_rules()}</span><small>{rulesSummary} ›</small>
      </button>
      {#if m.isHost && !m.running}
        <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => (archiveOpen = true)}>
          {msg.tm_archive()}
        </button>
      {/if}
      <button class="item" role="menuitem" aria-haspopup="dialog" onclick={() => (leaveOpen = true)}>
        {msg.tm_leave()}
      </button>
    </div>

    <div class="panel list">
      <div class="who">
        <Disc name={m.me.displayName} tone="you" size={32} />
        <div>
          {#if m.me.isGuest}
            <p class="guest"><strong>{m.me.displayName}</strong><GuestPill /></p>
          {:else}
            <strong>{m.me.displayName}</strong>
            <span>@{m.me.username}</span>
          {/if}
        </div>
      </div>
      {#each items as it (it.href)}
        <a class="item" role="menuitem" href={it.href}>
          <span>{it.label}</span><small aria-hidden="true">›</small>
        </a>
      {/each}
    </div>

    <button class="out" role="menuitem" onclick={() => ((open = false), logout())}>{msg.sign_out()}</button>
  </div>
{/if}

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
    gap: 10px;
    padding: 10px 16px calc(env(safe-area-inset-bottom) + 10px);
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
    padding: 0 4px;
  }
  .title strong,
  .title span,
  .who strong,
  .who span {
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
  .title span {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .list {
    display: flex;
    flex-direction: column;
    padding: 0 16px;
    border-radius: calc(22px * var(--radius-scale));
  }
  .item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 44px;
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
  .item + .item {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .item small {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 52px;
    border-bottom: var(--bw) solid var(--line);
  }
  .who > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.15;
  }
  .who strong {
    font-size: var(--fs-md);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .who .guest {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .who span {
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--muted);
  }
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--muted);
  }
  .out {
    flex: none;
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
