<script lang="ts">
  import { fade, fly } from 'svelte/transition';
  import type { Me } from '../lib/api';
  import { motion } from '../lib/cardMotion';
  import { m } from '../paraglide/messages.js';
  import Disc from './Disc.svelte';
  import QuickSettings from './QuickSettings.svelte';

  let {
    me,
    variant = 'desk',
    quick = false,
    onLogout,
  }: {
    me: Me;
    variant?: 'desk' | 'light' | 'phone';
    /** in a game: the settings you reach for while playing, right in the menu */
    quick?: boolean;
    onLogout: () => void;
  } = $props();

  let open = $state(false);
  let root = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();

  const items = $derived([
    { href: '#/account', label: m.acc_title() },
    { href: '#/stats', label: m.st_mine() },
    { href: '#/settings', label: m.set_title() },
    ...(me.isAdmin ? [{ href: '#/admin/users', label: m.adm_title(), admin: true }] : []),
  ]);

  function close(focus = false) {
    open = false;
    if (focus) button?.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') close(true);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const links = [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const i = links.indexOf(document.activeElement as HTMLElement);
      links[(i + (e.key === 'ArrowDown' ? 1 : links.length - 1)) % links.length]?.focus();
      e.preventDefault();
    }
  }

  function onPointer(e: PointerEvent) {
    if (open && root && !root.contains(e.target as Node)) close();
  }
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} onhashchange={() => close()} />

<div class="pm" bind:this={root}>
  <button
    bind:this={button}
    class="trigger {variant}"
    aria-label={m.menu_label()}
    aria-haspopup="menu"
    aria-expanded={open}
    onclick={() => (open = !open)}>
    <Disc name={me.displayName} tone="you" size={variant === 'phone' ? 44 : 32} />
    {#if variant !== 'phone'}
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path
          d="M2.5 4.5L6 8l3.5-3.5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round" />
      </svg>
    {/if}
  </button>

  {#if open}
    <button
      class="scrim"
      aria-label={m.close()}
      tabindex="-1"
      onclick={() => close(true)}
      transition:fade={{ duration: motion(160) }}></button>
    <div
      class="menu"
      role="menu"
      aria-label={m.menu_label()}
      transition:fly={{ y: 12, duration: motion(200) }}
      {@attach (el) => el.querySelector<HTMLElement>('[role="menuitem"]')?.focus()}>
      <span class="grip" aria-hidden="true"></span>
      <div class="who">
        <Disc name={me.displayName} tone="you" size={44} />
        <div>
          <strong>{me.displayName}</strong>
          <span>@{me.username}</span>
        </div>
      </div>
      {#if quick}
        <div class="quick">
          <span class="kicker">{m.menu_for_you()}</span>
          <QuickSettings items={['sound', 'motion', 'deck']} />
        </div>
      {/if}
      <nav>
        {#each items as it (it.href)}
          <a href={it.href} role="menuitem">
            <span>
              {it.label}{#if it.admin}<span class="badge">Admin</span>{/if}
            </span>
            <span aria-hidden="true" class="chev">›</span>
          </a>
        {/each}
      </nav>
      <button class="out" role="menuitem" onclick={() => (close(), onLogout())}>{m.sign_out()}</button>
    </div>
  {/if}
</div>

<style>
  .pm {
    position: relative;
  }
  .trigger {
    display: flex;
    align-items: center;
    gap: 6px;
    height: var(--tap);
    padding: 0 10px 0 4px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
  }
  .trigger :global(.disc) {
    border-width: var(--bw-thin);
  }
  .trigger.light {
    border-color: var(--onTable);
  }
  .trigger.phone {
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
  }
  .trigger.phone :global(.disc) {
    border-width: var(--bw);
  }
  .scrim {
    display: none;
  }
  .menu:has(.quick) {
    width: 360px;
  }
  .menu {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: var(--z-toast);
    width: 320px;
    max-height: calc(100dvh - 90px);
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 18px;
    border: var(--bw) solid var(--line);
    border-radius: var(--r-card);
    background: var(--surface);
    color: var(--ink);
    box-shadow: var(--sh-float);
  }
  .grip {
    display: none;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .who > div {
    min-width: 0;
  }
  .who strong,
  .who span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .who strong {
    font-size: 1.125rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .who span {
    font-size: var(--fs-sm);
    font-weight: 500;
    color: var(--muted);
  }
  .quick {
    display: flex;
    flex-direction: column;
  }
  .kicker {
    padding-bottom: 2px;
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  nav {
    display: flex;
    flex-direction: column;
  }
  nav a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    min-height: 48px;
    color: var(--ink);
    font-size: 1rem;
    font-weight: 800;
    text-decoration: none;
  }
  nav a + a {
    border-top: var(--bw-hair) solid var(--divider);
  }
  nav a > span:first-child {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .badge {
    padding: 2px 8px;
    border-radius: calc(12px * var(--radius-scale));
    background: var(--fill);
    color: var(--onFill);
    font-size: var(--fs-label);
    font-weight: 800;
  }
  .chev {
    font-size: 1.125rem;
    font-weight: 900;
    font-family: var(--font-display);
    color: var(--muted);
  }
  .out {
    height: var(--tap);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    cursor: pointer;
  }

  @media (max-width: 760px) {
    .scrim {
      display: block;
      position: fixed;
      inset: 0;
      z-index: var(--z-modal);
      border: 0;
      background: var(--scrim);
    }
    .menu {
      position: fixed;
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: auto;
      padding: 12px 18px calc(env(safe-area-inset-bottom) + 14px);
      border: 0;
      border-radius: var(--r-sheet) var(--r-sheet) 0 0;
      background: var(--paper);
      box-shadow: none;
    }
    .grip {
      display: block;
      width: 44px;
      height: 5px;
      margin: 0 auto;
      border-radius: calc(3px * var(--radius-scale));
      background: var(--line-soft);
    }
  }
</style>
