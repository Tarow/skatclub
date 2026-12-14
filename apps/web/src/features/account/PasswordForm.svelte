<script lang="ts">
  import { PASSWORD_MIN } from '@skat/api';
  import { api, type Account, describeError } from '../../lib/api';
  import { m } from '../../paraglide/messages.js';

  let {
    id,
    needsCurrent,
    onDone,
    busy = $bindable(false),
  }: { id: string; needsCurrent: boolean; onDone: (a: Account) => void; busy?: boolean } = $props();

  let current = $state('');
  let next = $state('');
  let repeat = $state('');
  let error = $state<unknown>(null);
  const mismatch = $derived(repeat.length > 0 && repeat !== next);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (mismatch) return;
    busy = true;
    error = null;
    try {
      onDone(await api('POST /api/account/password', { current: needsCurrent ? current : undefined, next }));
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<form {id} class="pwform" onsubmit={submit}>
  {#if needsCurrent}
    <label class="field">
      <span class="field-label">{m.pw_current()}</span>
      <input type="password" bind:value={current} autocomplete="current-password" required />
    </label>
  {/if}
  <label class="field">
    <span class="field-label">{m.pw_new()}</span>
    <input type="password" bind:value={next} autocomplete="new-password" required minlength={PASSWORD_MIN} />
    <span class="field-hint">{m.password_min()}</span>
  </label>
  <label class="field">
    <span class="field-label">{m.pw_new_repeat()}</span>
    <input type="password" bind:value={repeat} autocomplete="new-password" required aria-invalid={mismatch} />
    {#if mismatch}<span class="field-error">{m.password_mismatch()}</span>{/if}
  </label>
  {#if error}<p class="field-error" role="alert">{describeError(error)}</p>{/if}
</form>

<style>
  .pwform {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
</style>
