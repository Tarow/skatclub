<script lang="ts">
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';

  let { open = $bindable(false), onDone }: { open?: boolean; onDone?: () => void } = $props();
</script>

<Dialog bind:open title={m.tm_archive_title()}>
  <p class="note">{m.tm_archive_note()}</p>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{m.cancel()}</Button>
    <Button
      variant="primary"
      onclick={() => {
        open = false;
        onDone?.();
        socket.send({ type: 'archive' });
      }}>
      {m.tm_archive_confirm()}
    </Button>
  {/snippet}
</Dialog>

<style>
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--muted);
  }
</style>
