<script lang="ts">
  import { api, type Account } from '../lib/api';

  let {
    id,
    needsCurrent,
    onDone,
    busy = $bindable(false),
  }: { id: string; needsCurrent: boolean; onDone: (a: Account) => void; busy?: boolean } = $props();

  let current = $state('');
  let next = $state('');
  let repeat = $state('');
  let error = $state<string | null>(null);
  const mismatch = $derived(repeat.length > 0 && repeat !== next);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (mismatch) return;
    busy = true;
    error = null;
    try {
      onDone(await api<Account>('/api/account/password', { current: needsCurrent ? current : undefined, next }));
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<form {id} class="pwform" onsubmit={submit}>
  {#if needsCurrent}
    <label class="field">
      <span class="field-label">Aktuelles Passwort</span>
      <input type="password" bind:value={current} autocomplete="current-password" required />
    </label>
  {/if}
  <label class="field">
    <span class="field-label">Neues Passwort</span>
    <input type="password" bind:value={next} autocomplete="new-password" required minlength="8" />
    <span class="field-hint">Mindestens 8 Zeichen</span>
  </label>
  <label class="field">
    <span class="field-label">Neues Passwort wiederholen</span>
    <input type="password" bind:value={repeat} autocomplete="new-password" required aria-invalid={mismatch} />
    {#if mismatch}<span class="field-error">Die Passwörter sind nicht gleich.</span>{/if}
  </label>
  {#if error}<p class="field-error" role="alert">{error}</p>{/if}
</form>

<style>
  .pwform {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
</style>
