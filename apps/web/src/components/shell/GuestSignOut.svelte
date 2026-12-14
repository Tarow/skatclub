<script lang="ts">
  import { api, type Me } from '../../lib/api';
  import { signOutNow } from '../../lib/session';
  import { m } from '../../paraglide/messages.js';
  import Button from '../ui/Button.svelte';
  import Dialog from '../ui/Dialog.svelte';
  import Disc from '../ui/Disc.svelte';
  import GuestPill from '../ui/GuestPill.svelte';

  let { me, open = $bindable(false) }: { me: Me; open?: boolean } = $props();

  // a guest's table list holds only the tables they sit at
  let tables = $state<string[] | null>(null);
  $effect(() => {
    if (!open) return;
    tables = null;
    api('GET /api/tables').then(
      (list) => (tables = list.map((t) => t.name)),
      () => (tables = []),
    );
  });

  const note = $derived(
    !tables?.length
      ? m.guest_out_none()
      : tables.length === 1
        ? m.guest_out_one({ name: tables[0]! })
        : m.guest_out_many(),
  );
</script>

<Dialog bind:open title={m.guest_out_title()}>
  <div class="who">
    <Disc name={me.displayName} tone="you" size={44} />
    <strong>{me.displayName}</strong>
    <GuestPill />
  </div>
  <p class="note" aria-busy={!tables}>{tables ? note : ''}</p>
  {#snippet footer()}
    <Button variant="alert" size="lg" onclick={() => ((open = false), signOutNow())}>{m.sign_out()}</Button>
    <Button variant="primary" size="lg" onclick={() => (open = false)}>{m.cancel()}</Button>
  {/snippet}
</Dialog>

<style>
  .who {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .who strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1.125rem;
    font-weight: 900;
    font-family: var(--font-display);
  }
  .note {
    min-height: 3em;
    margin-top: 14px;
    font-size: var(--fs-md);
    line-height: 1.45;
    color: var(--muted2);
  }
</style>
