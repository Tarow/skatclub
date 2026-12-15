<script lang="ts">
  import type { Snippet } from 'svelte';
  import { links } from '../../lib/routes';
  import type { Me } from '../../lib/api';
  import { logout } from '../../lib/session';
  import { m } from '../../paraglide/messages.js';
  import ProfileMenu from '../shell/ProfileMenu.svelte';

  /** me: the phone gets the profile menu next to the back button (desktop has it in the top bar) */
  /** back: "phone" leaves the desktop without the back button, its top bar leads home */
  /** children: a control at the right end on the desktop, under the title on the phone */
  let {
    title,
    me,
    back = 'always',
    children,
  }: { title: string; me?: Me; back?: 'always' | 'phone'; children?: Snippet } = $props();

  function goBack(e: MouseEvent) {
    // opened straight from a link or bookmark: there is no app screen to go back to
    if (history.length > 1) {
      e.preventDefault();
      history.back();
    }
  }
</script>

<div class="page-head">
  <a class="back" class:phone={back === 'phone'} href={links.lobby} onclick={goBack}>{m.nav_back()}</a>
  <h1 class="display">{title}</h1>
  {#if children}<div class="extra">{@render children()}</div>{/if}
  {#if me}<span class="menu"><ProfileMenu {me} variant="phone" onLogout={logout} /></span>{/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .page-head {
    display: flex;
    align-items: center;
    gap: var(--sp-4);
    min-width: 0;
  }
  .back {
    flex: none;
    display: inline-grid;
    place-items: center;
    height: var(--tap);
    padding: 0 22px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    min-width: 0;
    font-size: 2.5rem;
    line-height: 1;
  }
  .menu {
    display: none;
  }
  .extra {
    margin-left: auto;
  }
  @media not (--phone) {
    .back.phone {
      display: none;
    }
  }
  @media (--phone) {
    .page-head {
      flex-wrap: wrap;
      gap: 12px var(--sp-3);
    }
    .menu {
      display: block;
      margin-left: auto;
    }
    h1 {
      flex: 1 0 100%;
      order: 1;
      padding: 0 2px;
      font-size: var(--fs-3xl);
    }
    .extra {
      flex: 1 0 100%;
      order: 2;
      margin: 4px 0 0;
    }
  }
</style>
