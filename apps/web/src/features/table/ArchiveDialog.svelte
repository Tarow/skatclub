<script lang="ts">
  import { socket } from '../../lib/socket.svelte';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';

  /** `training`: ending a training table deletes it, so it is left rather than archived */
  let {
    open = $bindable(false),
    onDone,
    training = false,
  }: { open?: boolean; onDone?: () => void; training?: boolean } = $props();
</script>

<Dialog bind:open title={training ? m.tm_training_end_title() : m.tm_archive_title()}>
  <p class="note">{training ? m.tm_training_end_note() : m.tm_archive_note()}</p>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{m.cancel()}</Button>
    <Button
      variant="primary"
      onclick={() => {
        open = false;
        onDone?.();
        socket.send({ type: training ? 'leave' : 'archive' });
      }}>
      {training ? m.tm_training_end_confirm() : m.tm_archive_confirm()}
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
