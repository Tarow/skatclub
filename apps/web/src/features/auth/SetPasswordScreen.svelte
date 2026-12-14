<script lang="ts">
  import type { Account, Me } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';
  import Brand from '../../components/shell/Brand.svelte';
  import Button from '../../components/ui/Button.svelte';
  import PasswordForm from '../account/PasswordForm.svelte';

  let { me, onDone, onLogout }: { me: Me; onDone: (a: Account) => void; onLogout: () => void } = $props();
  let busy = $state(false);
</script>

<!-- shown after logging in with a one-time password; the server refuses everything else until it is replaced -->
<main>
  <div class="card panel">
    <Brand />
    <h1 class="display">{m.sp_welcome({ name: me.displayName || me.username })}</h1>
    <p>{m.sp_note()}</p>
    <PasswordForm id="pw-first" needsCurrent={false} bind:busy {onDone} />
    <Button type="submit" form="pw-first" variant="primary" size="lg" block disabled={busy}>{m.sp_save()}</Button>
    <button type="button" class="out" onclick={onLogout}>{m.sign_out()}</button>
  </div>
</main>

<style>
  main {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: var(--sp-5);
    background: var(--table);
  }
  .card {
    width: min(28rem, 100%);
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-8) var(--sp-6);
  }
  h1 {
    font-size: var(--fs-3xl);
  }
  p {
    color: var(--muted);
    line-height: 1.45;
  }
  .out {
    align-self: center;
    border: 0;
    background: none;
    font-weight: 700;
    color: var(--muted);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
