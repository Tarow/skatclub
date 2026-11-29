<script lang="ts">
  import type { Account } from '../lib/api';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import PasswordForm from './PasswordForm.svelte';

  let {
    open = $bindable(false),
    hasPassword,
    onDone,
  }: { open?: boolean; hasPassword: boolean; onDone: (a: Account) => void } = $props();
  let busy = $state(false);
</script>

<Dialog bind:open title={hasPassword ? 'Passwort ändern' : 'Passwort setzen'}>
  {#if open}
    <PasswordForm
      id="pw-dialog"
      needsCurrent={hasPassword}
      bind:busy
      onDone={(a) => {
        open = false;
        onDone(a);
      }}
    />
  {/if}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>Abbrechen</Button>
    <Button type="submit" form="pw-dialog" variant="primary" disabled={busy}>Speichern</Button>
  {/snippet}
</Dialog>
