<script lang="ts">
  import { socket } from '../../lib/socket.svelte';
  import { m as msg } from '../../paraglide/messages.js';
  import Button from '../Button.svelte';
  import Dialog from '../Dialog.svelte';

  let { open = $bindable(false), onDone }: { open?: boolean; onDone?: () => void } = $props();
</script>

<Dialog bind:open title={msg.tm_archive_title()}>
  <p class="note">{msg.tm_archive_note()}</p>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{msg.cancel()}</Button>
    <Button
      variant="primary"
      onclick={() => {
        open = false;
        onDone?.();
        socket.send({ type: 'archive' });
      }}>
      {msg.tm_archive_confirm()}
    </Button>
  {/snippet}
</Dialog>

<style>
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--c-muted);
  }
</style>
