<script lang="ts">
  import type { Account } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import PasswordForm from './PasswordForm.svelte';

  let {
    open = $bindable(false),
    hasPassword,
    onDone,
  }: { open?: boolean; hasPassword: boolean; onDone: (a: Account) => void } = $props();
  let busy = $state(false);
</script>

<Dialog bind:open title={hasPassword ? m.pw_change() : m.pw_set()}>
  {#if open}
    <PasswordForm
      id="pw-dialog"
      needsCurrent={hasPassword}
      bind:busy
      onDone={(a) => {
        open = false;
        onDone(a);
      }} />
  {/if}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{m.cancel()}</Button>
    <Button type="submit" form="pw-dialog" variant="primary" disabled={busy}>{m.save()}</Button>
  {/snippet}
</Dialog>
