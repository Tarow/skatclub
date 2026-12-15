<script lang="ts">
  import { onMount } from 'svelte';
  import { type OidcTestResult, DEFAULT_OIDC_PROVIDER_NAME } from '@skat/api';
  import { type AdminAuth, type Setting, api, describeError } from '../../lib/api';
  import { errorText } from '../../lib/errors';
  import { dateFmt, rich } from '../../lib/format';
  import { m } from '../../paraglide/messages.js';
  import { copyText, reportError, toasts } from '../../lib/toast.svelte';
  import Button from '../../components/ui/Button.svelte';
  import KeyIcon from '../../components/icons/KeyIcon.svelte';
  import LockIcon from '../../components/icons/LockIcon.svelte';

  const TEXT_KEYS = ['oidcProviderName', 'oidcIssuerUrl', 'oidcClientId', 'oidcClientSecret'] as const;
  type TextKey = (typeof TEXT_KEYS)[number];
  type BoolKey = 'registrationEnabled' | 'passwordLoginEnabled' | 'oidcEnabled' | 'oidcAutoCreate' | 'guestsEnabled';

  const ENV: Record<TextKey | BoolKey, string> = {
    registrationEnabled: 'REGISTRATION_ENABLED',
    passwordLoginEnabled: 'PASSWORD_LOGIN_ENABLED',
    oidcEnabled: 'OIDC_ENABLED',
    oidcProviderName: 'OIDC_PROVIDER_NAME',
    oidcIssuerUrl: 'OIDC_ISSUER_URL',
    oidcClientId: 'OIDC_CLIENT_ID',
    oidcClientSecret: 'OIDC_CLIENT_SECRET',
    oidcAutoCreate: 'OIDC_AUTO_CREATE',
    guestsEnabled: 'GUESTS_ENABLED',
  };

  let a = $state<AdminAuth | null>(null);
  let draft = $state<Record<TextKey, string>>({
    oidcProviderName: '',
    oidcIssuerUrl: '',
    oidcClientId: '',
    oidcClientSecret: '',
  });
  let saving = $state(false);
  let testing = $state(false);
  let test = $state<OidcTestResult | { ok: false; thrown: unknown } | null>(null);
  const testError = $derived(
    test && !test.ok ? ('thrown' in test ? describeError(test.thrown) : errorText(test.error, test.params)) : '',
  );

  function load(next: AdminAuth) {
    a = next;
    draft = {
      oidcProviderName: next.oidcProviderName.value,
      oidcIssuerUrl: next.oidcIssuerUrl.value,
      oidcClientId: next.oidcClientId.value,
      oidcClientSecret: '',
    };
  }
  onMount(() => {
    api('GET /api/admin/auth').then(load, reportError);
  });

  const locked = (s: Setting<unknown>) => s.source === 'env';
  const provider = $derived(a?.oidcProviderName.value ?? DEFAULT_OIDC_PROVIDER_NAME);
  const dirtyKeys = $derived.by(() => {
    const cur = a;
    if (!cur) return [];
    return TEXT_KEYS.filter((k) =>
      k === 'oidcClientSecret' ? draft[k] !== '' : !locked(cur[k]) && draft[k].trim() !== cur[k].value,
    );
  });

  async function put(patch: Record<string, unknown>) {
    try {
      load(await api('PUT /api/admin/auth', patch));
      return true;
    } catch (err) {
      toasts.push('error', describeError(err), 7000);
      return false;
    }
  }

  async function toggle(key: BoolKey, e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    if (!(await put({ [key]: input.checked }))) input.checked = !input.checked;
  }

  async function saveFields(e: SubmitEvent) {
    e.preventDefault();
    saving = true;
    if (await put(Object.fromEntries(dirtyKeys.map((k) => [k, draft[k]])))) {
      toasts.push('success', m.aa_saved());
      test = null;
    }
    saving = false;
  }

  async function runTest() {
    testing = true;
    const body = {
      issuerUrl: draft.oidcIssuerUrl,
      clientId: draft.oidcClientId,
      clientSecret: draft.oidcClientSecret || undefined,
    };
    test = await api('POST /api/admin/auth/test', body).catch((thrown) => ({ ok: false as const, thrown }));
    if (test.ok && a) a.oidcTestedAt = test.testedAt;
    testing = false;
  }
</script>

{#snippet lock(s: Setting<unknown>, key: keyof typeof ENV)}
  {#if locked(s)}<span class="lockmark" title={m.aa_from_env({ env: ENV[key] })}>
      <LockIcon /><span class="sr-only">{m.aa_from_env_sr({ env: ENV[key] })}</span>
    </span>{/if}
{/snippet}

{#snippet sw(key: BoolKey, title: string)}
  {@const s = a![key]}
  <div class="opt">
    <span>
      <strong id="lbl-{key}">{title}</strong>
    </span>
    <span class="lockmark">
      {#if locked(s)}<span title={m.aa_from_env({ env: ENV[key] })}>
          <LockIcon /><span class="sr-only">{m.aa_from_env_sr({ env: ENV[key] })}</span>
        </span>{/if}
      <input
        class="switch"
        type="checkbox"
        role="switch"
        aria-labelledby="lbl-{key}"
        checked={s.value}
        disabled={locked(s)}
        onchange={(e) => toggle(key, e)} />
    </span>
  </div>
{/snippet}

{#snippet field(key: TextKey, label: string, mono: boolean, type = 'text')}
  {@const s = a![key]}
  <label class="field small">
    <span class="field-label">{label}</span>
    {#if locked(s)}
      <span class="ro" class:mono title={m.aa_from_env({ env: ENV[key] })} aria-readonly="true">
        <span>{s.value || '—'}</span>{@render lock(s, key)}
      </span>
    {:else}
      <input
        class:mono
        {type}
        bind:value={draft[key]}
        placeholder={key === 'oidcClientSecret' && s.value ? m.aa_secret_kept() : ''}
        autocomplete="off" />
    {/if}
  </label>
{/snippet}

<div class="auth">
  <header class="head">
    <h1 class="display">{m.adm_signin()}</h1>
  </header>

  {#if a}
    <div class="split">
      <div class="stack">
        <div class="panel list">
          {@render sw('guestsEnabled', m.aa_guests())}
        </div>
        <form class="panel oidc" onsubmit={saveFields}>
          <div class="ohead">
            <div class="otitle">
              <KeyIcon />
              <strong>OIDC · {provider}</strong>
              {#if a.oidcActive && test?.ok !== false && a.oidcTestedAt}
                <span class="chip ok">{m.aa_connected()}</span>
              {:else if test && !test.ok}
                <span class="chip bad">{m.aa_unreachable()}</span>
              {/if}
            </div>
            <span class="lockmark">
              {#if locked(a.oidcEnabled)}<span title={m.aa_from_env({ env: ENV.oidcEnabled })}>
                  <LockIcon /><span class="sr-only">{m.aa_from_env_sr({ env: ENV.oidcEnabled })}</span>
                </span>{/if}
              <input
                class="switch"
                type="checkbox"
                role="switch"
                aria-label={m.aa_oidc_label()}
                checked={a.oidcEnabled.value}
                disabled={locked(a.oidcEnabled)}
                onchange={(e) => toggle('oidcEnabled', e)} />
            </span>
          </div>
          {#if a.oidcTestedAt}<small class="tested">
              {m.aa_tested({ when: dateFmt({ dateStyle: 'medium', timeStyle: 'short' }).format(a.oidcTestedAt) })}
            </small>{/if}
          {#if test && !test.ok}<p class="field-error" role="alert">{testError}</p>{/if}

          <div class="grid">
            {@render field('oidcProviderName', m.aa_provider(), false)}
            {@render field('oidcIssuerUrl', m.aa_issuer(), true)}
            {@render field('oidcClientId', m.aa_client_id(), true)}
            {@render field('oidcClientSecret', m.aa_secret(), true, 'password')}
            <div class="field small wide">
              <span class="field-label" id="redir">{m.aa_redirect()}</span>
              <span class="ro copy mono" aria-labelledby="redir">
                <span>{a.redirectUri}</span>
                <button type="button" onclick={() => copyText(a!.redirectUri, m.aa_redirect_copied())}>
                  {m.aa_copy()}
                </button>
              </span>
            </div>
          </div>
          <div class="auto">{@render sw('oidcAutoCreate', m.aa_autocreate())}</div>
          {#if a.oidcAdminClaim}
            <p class="claim">
              <LockIcon /><span>
                {#each rich(m.aa_claim({ claim: '\u0001' }), [a.oidcAdminClaim]) as part, i (i)}{#if part.bold}<code>
                      {part.text}
                    </code>{:else}{part.text}{/if}{/each}
              </span>
            </p>
          {/if}
          <div class="actions">
            <Button size="sm" onclick={runTest} disabled={testing || !draft.oidcIssuerUrl || !draft.oidcClientId}>
              {testing ? m.aa_testing() : m.aa_test()}
            </Button>
            {#if dirtyKeys.length}
              <Button size="sm" type="submit" variant="primary" disabled={saving}>{m.admin_save_changes()}</Button>
            {/if}
          </div>
        </form>
      </div>

      <div class="stack">
        <div class="panel list">
          {@render sw('registrationEnabled', m.aa_registration())}
          {@render sw('passwordLoginEnabled', m.aa_password())}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  @import '../../styles/breakpoints.css';

  .auth {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-4);
    flex-wrap: wrap;
  }
  h1 {
    font-size: 2.5rem;
    line-height: 1;
  }
  .claim {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted2);
  }
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    gap: 20px;
    align-items: start;
  }
  .stack {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
  .oidc {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
  }
  .ohead {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
  }
  .otitle {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .otitle strong {
    font-size: var(--fs-lg);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .chip.ok,
  .chip.bad {
    padding: 3px 10px;
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .chip.ok {
    background: var(--table);
    color: var(--onTable);
  }
  .chip.bad {
    background: var(--alert-tint);
    color: var(--alert);
  }
  .tested {
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .grid .field {
    min-width: 0;
  }
  .grid .wide {
    grid-column: 1 / -1;
  }
  .field.small :global(.field-label) {
    font-size: var(--fs-xs);
  }
  .field.small input {
    height: 46px;
    border-radius: calc(15px * var(--radius-scale));
    font-size: 0.875rem;
  }
  .mono {
    font-family: ui-monospace, Menlo, monospace;
  }
  .ro {
    height: 46px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 14px;
    border-radius: calc(15px * var(--radius-scale));
    background: var(--selected);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--muted2);
    overflow: hidden;
    white-space: nowrap;
  }
  .ro > span:first-child {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ro.copy {
    padding-right: 6px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
  }
  .ro.copy button {
    flex: none;
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: calc(16px * var(--radius-scale));
    background: var(--surface);
    font: inherit;
    font-family: Archivo, sans-serif;
    font-size: var(--fs-xs);
    font-weight: 800;
    cursor: pointer;
  }
  .lockmark {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    color: var(--muted);
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 0;
  }
  .oidc .opt {
    padding: 4px 0;
  }
  .opt + .opt {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .opt > span:first-child {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt strong {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .list {
    padding: 4px 20px;
  }
  .claim code {
    font-size: var(--fs-xs);
  }
  .auto {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .oidc .auto .opt {
    padding-top: 12px;
  }
  .actions {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 10px;
    margin-top: 10px;
  }
  @media (--single-column) {
    h1 {
      display: none;
    }
    .split {
      grid-template-columns: 1fr;
    }
    .grid {
      grid-template-columns: 1fr;
    }
  }
</style>
