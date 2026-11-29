<script lang="ts">
  import { onMount } from 'svelte';
  import type { ErrorParams } from '@skat/engine';
  import { type AdminAuth, type Setting, api, describeError } from '../../lib/api';
  import { errorText } from '../../lib/errors';
  import { dateFmt, rich } from '../../lib/i18n.svelte';
  import { m } from '../../paraglide/messages.js';
  import { copyText, reportError, toasts } from '../../lib/toast.svelte';
  import Button from '../Button.svelte';
  import KeyIcon from '../KeyIcon.svelte';
  import LockIcon from '../LockIcon.svelte';

  type TextKey = 'oidcProviderName' | 'oidcIssuerUrl' | 'oidcClientId' | 'oidcClientSecret';
  type BoolKey = 'registrationEnabled' | 'passwordLoginEnabled' | 'oidcEnabled' | 'oidcAutoCreate';

  const ENV: Record<TextKey | BoolKey, string> = {
    registrationEnabled: 'REGISTRATION_ENABLED',
    passwordLoginEnabled: 'PASSWORD_LOGIN_ENABLED',
    oidcEnabled: 'OIDC_ENABLED',
    oidcProviderName: 'OIDC_PROVIDER_NAME',
    oidcIssuerUrl: 'OIDC_ISSUER_URL',
    oidcClientId: 'OIDC_CLIENT_ID',
    oidcClientSecret: 'OIDC_CLIENT_SECRET',
    oidcAutoCreate: 'OIDC_AUTO_CREATE',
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
  let test = $state<{ ok: boolean; error?: string; params?: ErrorParams; thrown?: unknown } | null>(null);
  const testError = $derived(
    test && !test.ok
      ? test.thrown !== undefined
        ? describeError(test.thrown)
        : errorText(test.error, test.params)
      : '',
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
    api<AdminAuth>('/api/admin/auth').then(load, reportError);
  });

  const locked = (s: Setting<unknown>) => s.source === 'env';
  const anyLocked = $derived(!!a && (Object.keys(ENV) as (keyof typeof ENV)[]).some((k) => locked(a![k])));
  const provider = $derived(a?.oidcProviderName.value || 'SSO');
  const dirtyKeys = $derived(
    a
      ? (Object.keys(draft) as TextKey[]).filter((k) =>
          k === 'oidcClientSecret' ? draft[k] !== '' : !locked(a![k]) && draft[k].trim() !== a![k].value,
        )
      : [],
  );

  async function put(patch: Record<string, unknown>) {
    try {
      load(await api<AdminAuth>('/api/admin/auth', patch, 'PUT'));
      return true;
    } catch (err) {
      toasts.push('error', (err as Error).message, 7000);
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
    test = await api<{ ok: boolean; error?: string; params?: ErrorParams; testedAt?: number }>(
      '/api/admin/auth/test',
      body,
    ).catch((thrown) => ({ ok: false, thrown }));
    if (test.ok && a) a.oidcTestedAt = (test as { testedAt?: number }).testedAt ?? Date.now();
    testing = false;
  }
</script>

{#snippet lock(s: Setting<unknown>, key: keyof typeof ENV)}
  {#if locked(s)}<span class="lockmark" title={m.aa_from_env({ env: ENV[key] })}>
      <LockIcon /><span class="sr-only">{m.aa_from_env_sr({ env: ENV[key] })}</span>
    </span>{/if}
{/snippet}

{#snippet sw(key: BoolKey, title: string, hint: string)}
  {@const s = a![key]}
  <div class="opt">
    <span>
      <strong id="lbl-{key}">{title}</strong>
      {#if !locked(s)}<small>{hint}</small>{/if}
    </span>
    {#if locked(s)}
      <span class="pill" title={m.aa_from_env({ env: ENV[key] })}>{s.value ? m.aa_on() : m.aa_off()}<LockIcon /></span>
    {:else}
      <input
        class="switch"
        type="checkbox"
        role="switch"
        aria-labelledby="lbl-{key}"
        checked={s.value}
        onchange={(e) => toggle(key, e)} />
    {/if}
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
    {#if anyLocked}
      <p class="envnote"><LockIcon /><span>{m.aa_env_note()}</span></p>
    {/if}
  </header>

  {#if a}
    <div class="split">
      <div class="stack">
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
            {#if locked(a.oidcEnabled)}
              <span class="pill" title={m.aa_from_env({ env: ENV.oidcEnabled })}>
                {a.oidcEnabled.value ? m.aa_on() : m.aa_off()}<LockIcon />
              </span>
            {:else}
              <input
                class="switch"
                type="checkbox"
                role="switch"
                aria-label={m.aa_oidc_label()}
                checked={a.oidcEnabled.value}
                onchange={(e) => toggle('oidcEnabled', e)} />
            {/if}
          </div>
          {#if a.oidcTestedAt}<small class="tested">
              {m.aa_tested({ when: dateFmt({ dateStyle: 'medium', timeStyle: 'short' }).format(a.oidcTestedAt) })}
            </small>{/if}
          {#if test && !test.ok}<p class="field-error" role="alert">{testError}</p>{/if}

          <div class="grid">
            {@render field('oidcProviderName', m.aa_provider(), false)}
            {@render field('oidcClientId', m.aa_client_id(), true)}
            {@render field('oidcIssuerUrl', m.aa_issuer(), true)}
            {@render field('oidcClientSecret', m.aa_secret(), true, 'password')}
          </div>
          <div class="field small">
            <span class="field-label" id="redir">{m.aa_redirect()}</span>
            <span class="ro copy mono" aria-labelledby="redir">
              <span>{a.redirectUri}</span>
              <button type="button" onclick={() => copyText(a!.redirectUri, m.aa_redirect_copied())}>
                {m.aa_copy()}
              </button>
            </span>
          </div>
          {@render sw('oidcAutoCreate', m.aa_autocreate(), m.aa_autocreate_hint())}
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
            <Button onclick={runTest} disabled={testing || !draft.oidcIssuerUrl || !draft.oidcClientId}>
              {testing ? m.aa_testing() : m.aa_test()}
            </Button>
            {#if dirtyKeys.length}
              <Button type="submit" variant="primary" disabled={saving}>{m.admin_save_changes()}</Button>
            {/if}
          </div>
        </form>
      </div>

      <div class="stack">
        <div class="panel list">
          {@render sw('registrationEnabled', m.aa_registration(), m.aa_registration_hint())}
          {@render sw('passwordLoginEnabled', m.aa_password(), m.aa_password_hint({ provider }))}
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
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
  .envnote,
  .claim {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--c-text-2);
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
  }
  .chip.ok {
    padding: 3px 10px;
    background: var(--c-cobalt);
    color: var(--c-white);
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .chip.bad {
    padding: 3px 10px;
    background: var(--c-lost-tint);
    color: var(--c-error);
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .tested,
  small {
    font-size: var(--fs-xs);
    color: var(--c-muted);
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .field.small :global(.field-label) {
    font-size: var(--fs-xs);
  }
  .field.small input {
    height: 46px;
    border-radius: 15px;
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
    border-radius: 15px;
    background: var(--c-chip);
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--c-text-2);
    overflow: hidden;
    white-space: nowrap;
  }
  .ro > span:first-child {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ro.copy {
    padding-right: 6px;
    border: var(--bw) solid var(--c-ink);
  }
  .ro.copy button {
    flex: none;
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: 16px;
    background: var(--c-white);
    font: inherit;
    font-family: Archivo, sans-serif;
    font-size: var(--fs-xs);
    font-weight: 800;
    cursor: pointer;
  }
  .lockmark,
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--c-muted);
  }
  .pill {
    flex: none;
    height: 32px;
    padding: 0 12px;
    border-radius: 16px;
    background: var(--c-chip);
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--c-text-2);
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
    border-top: 1.5px solid var(--c-line);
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
  .opt small {
    font-size: var(--fs-sm);
    line-height: 1.35;
  }
  .list {
    padding: 4px 20px;
  }
  .claim code {
    font-size: var(--fs-xs);
  }
  .actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
  @media (max-width: 1000px) {
    h1 {
      display: none;
    }
    .split {
      grid-template-columns: 1fr;
    }
    .split > .stack:last-child {
      order: -1;
    }
    .grid {
      grid-template-columns: 1fr;
    }
  }
</style>
