<script lang="ts" module>
  import type { Me } from '../lib/api';
  import { links } from '../lib/routes';
  import { m } from '../paraglide/messages.js';

  /** the profile part of every menu, also the phone table menu's */
  export function profileItems(me: Me) {
    if (me.isGuest) return [{ href: links.settings, label: m.set_title() }];
    return [
      { href: links.stats(), label: m.st_mine() },
      { href: links.account, label: m.acc_title() },
      { href: links.settings, label: m.set_title() },
      ...(me.isAdmin ? [{ href: links.admin('users'), label: m.adm_title() }] : []),
    ];
  }

  /** the line under the name: the handle, which a guest does not have */
  export const handleOf = (me: Me) => (me.isGuest ? m.guest_label() : `@${me.username}`);
  /** a guest who signs out cannot come back as the same guest */
  export const signOutLabel = (me: Me) => (me.isGuest ? m.guest_sign_out() : m.sign_out());

  export function moveMenuFocus(root: HTMLElement | undefined, e: KeyboardEvent) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...(root?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.findIndex((el) => el === document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
    e.preventDefault();
  }
</script>

<script lang="ts">
  import type { Snippet } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade, fly } from 'svelte/transition';
  import { motion } from '../lib/cardMotion';
  import Disc from './Disc.svelte';

  let {
    me,
    variant = 'desk',
    open = $bindable(false),
    head,
    onLogout,
  }: {
    me: Me;
    variant?: 'desk' | 'phone';
    open?: boolean;
    /** menu items above the profile part, e.g. the current table's */
    head?: Snippet;
    onLogout: () => void;
  } = $props();

  let root = $state<HTMLElement>();
  let button = $state<HTMLButtonElement>();
  const narrow = new MediaQuery('max-width: 760px');

  const items = $derived(profileItems(me));

  function close(focus = false) {
    open = false;
    if (focus) button?.focus();
  }

  function onKey(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === 'Escape') close(true);
    moveMenuFocus(root, e);
  }

  function onPointer(e: PointerEvent) {
    if (open && root && !(e.target instanceof Node && root.contains(e.target))) close();
  }
</script>

<svelte:window onkeydown={onKey} onpointerdown={onPointer} onhashchange={() => close()} />

<div class="pm" class:sheet={narrow.current} bind:this={root}>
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
      {#if head}
        <div class="head">{@render head()}</div>
      {/if}
      <div class="who">
        <Disc name={me.displayName} tone="you" size={44} />
        <div>
          <strong>{me.displayName}</strong>
          <span>{handleOf(me)}</span>
        </div>
      </div>
      <nav>
        {#each items as it (it.href)}
          <a href={it.href} role="menuitem">
            <span>{it.label}</span>
            <span aria-hidden="true" class="chev">›</span>
          </a>
        {/each}
      </nav>
      <button class="out" role="menuitem" onclick={() => (close(), onLogout())}>{signOutLabel(me)}</button>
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
  /* the block above runs to the menu edges and ends in an ink rule */
  .head {
    margin: -18px -18px 0;
    padding: 18px 18px 8px;
    border-bottom: var(--bw) solid var(--line);
  }
  .head :global(.label) {
    display: block;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
  }
  .head :global(.item) {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: 1rem;
    font-weight: 800;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .head :global(.item + .item) {
    border-top: var(--bw-hair) solid var(--divider);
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

  /* phone: a bottom sheet */
  .sheet .scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    border: 0;
    background: var(--scrim);
  }
  .sheet .menu {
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
  .sheet .grip {
    display: block;
    width: 44px;
    height: 5px;
    margin: 0 auto;
    border-radius: calc(3px * var(--radius-scale));
    background: var(--line-soft);
  }
</style>
