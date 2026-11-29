<script lang="ts">
  import { onMount } from 'svelte';
  import { type AdminAuth, type Setting, api } from '../../lib/api';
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
  let test = $state<{ ok: boolean; error?: string } | null>(null);
  const when = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' });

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
      toasts.push('success', 'Anmeldung gesichert');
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
    test = await api<{ ok: boolean; error?: string; testedAt?: number }>('/api/admin/auth/test', body).catch((err) => ({
      ok: false,
      error: (err as Error).message,
    }));
    if (test.ok && a) a.oidcTestedAt = (test as { testedAt?: number }).testedAt ?? Date.now();
    testing = false;
  }
</script>

{#snippet lock(s: Setting<unknown>, key: keyof typeof ENV)}
  {#if locked(s)}<span class="lockmark" title="Aus {ENV[key]}">
      <LockIcon /><span class="sr-only">aus {ENV[key]}</span>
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
      <span class="pill" title="Aus {ENV[key]}">{s.value ? 'An' : 'Aus'}<LockIcon /></span>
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
      <span class="ro" class:mono title="Aus {ENV[key]}" aria-readonly="true">
        <span>{s.value || '—'}</span>{@render lock(s, key)}
      </span>
    {:else}
      <input
        class:mono
        {type}
        bind:value={draft[key]}
        placeholder={key === 'oidcClientSecret' && s.value ? '•••••••• (gesetzt, leer lassen zum Behalten)' : ''}
        autocomplete="off" />
    {/if}
  </label>
{/snippet}

<div class="auth">
  <header class="head">
    <h1 class="display">Anmeldung</h1>
    {#if anyLocked}
      <p class="envnote"><LockIcon /><span>Werte mit Schloss kommen aus der Server-Konfiguration.</span></p>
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
                <span class="chip ok">✓ verbunden</span>
              {:else if test && !test.ok}
                <span class="chip bad">nicht erreichbar</span>
              {/if}
            </div>
            {#if locked(a.oidcEnabled)}
              <span class="pill" title="Aus {ENV.oidcEnabled}">{a.oidcEnabled.value ? 'An' : 'Aus'}<LockIcon /></span>
            {:else}
              <input
                class="switch"
                type="checkbox"
                role="switch"
                aria-label="OIDC-Anmeldung"
                checked={a.oidcEnabled.value}
                onchange={(e) => toggle('oidcEnabled', e)} />
            {/if}
          </div>
          {#if a.oidcTestedAt}<small class="tested">zuletzt getestet {when.format(a.oidcTestedAt)}</small>{/if}
          {#if test && !test.ok}<p class="field-error" role="alert">{test.error}</p>{/if}

          <div class="grid">
            {@render field('oidcProviderName', 'Anbieter', false)}
            {@render field('oidcClientId', 'Client-ID', true)}
            {@render field('oidcIssuerUrl', 'Issuer-URL', true)}
            {@render field('oidcClientSecret', 'Client-Secret', true, 'password')}
          </div>
          <div class="field small">
            <span class="field-label" id="redir">Redirect-URI · beim Anbieter eintragen</span>
            <span class="ro copy mono" aria-labelledby="redir">
              <span>{a.redirectUri}</span>
              <button type="button" onclick={() => copyText(a!.redirectUri, 'Redirect-URI kopiert')}>kopieren</button>
            </span>
          </div>
          {@render sw(
            'oidcAutoCreate',
            'Unbekannte Nutzer automatisch anlegen',
            'Aus: nur wer schon ein Konto hat, kommt rein. Zugeordnet wird über die E-Mail-Adresse.',
          )}
          {#if a.oidcAdminClaim}
            <p class="claim">
              <LockIcon /><span>Admin wird, wessen Konto die Angabe <code>{a.oidcAdminClaim}</code> mitbringt.</span>
            </p>
          {/if}
          <div class="actions">
            <Button onclick={runTest} disabled={testing || !draft.oidcIssuerUrl || !draft.oidcClientId}>
              {testing ? 'Teste …' : 'Verbindung testen'}
            </Button>
            {#if dirtyKeys.length}
              <Button type="submit" variant="primary" disabled={saving}>Änderungen sichern</Button>
            {/if}
          </div>
        </form>
      </div>

      <div class="stack">
        <div class="panel list">
          {@render sw(
            'registrationEnabled',
            'Offene Registrierung',
            'Aus: nur Admins legen Konten an. Der Tab „Registrieren“ verschwindet.',
          )}
          {@render sw(
            'passwordLoginEnabled',
            'Anmeldung mit Passwort',
            `Aus: alle melden sich nur noch über ${provider} an.`,
          )}
        </div>
        <div class="preview" aria-label="Vorschau der Anmeldung">
          <span class="kicker">So sieht die Anmeldung aus</span>
          <div class="mock" aria-hidden="true">
            {#if a.oidcActive}
              <span class="mbtn"><KeyIcon size={16} />Mit {provider} anmelden</span>
              {#if a.passwordLoginEnabled.value}<span class="mor"><i></i>oder mit Benutzername<i></i></span>{/if}
            {/if}
            {#if a.passwordLoginEnabled.value}
              <span class="mfield"></span>
              <span class="mfield"></span>
            {/if}
          </div>
          <small>
            {a.registrationEnabled.value && a.passwordLoginEnabled.value
              ? 'Mit offener Registrierung zeigt die Anmeldung zusätzlich den Tab „Registrieren“.'
              : 'Ohne Registrierung zeigt die Anmeldung keinen Tab „Registrieren“ und verweist auf die Admins.'}
          </small>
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
  .preview {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px;
    border: var(--bw) dashed var(--c-line-soft);
    border-radius: var(--r-card);
  }
  .kicker {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--c-muted);
  }
  .mock {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px;
    border-radius: 18px;
    background: var(--c-cream);
  }
  .mbtn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 38px;
    border: 2px solid var(--c-ink);
    border-radius: 19px;
    background: var(--c-white);
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .mor {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--c-muted);
  }
  .mor i {
    flex: 1;
    height: 1.5px;
    background: var(--c-switch-off);
  }
  .mfield {
    height: 30px;
    border: 2px solid var(--c-ink);
    border-radius: 12px;
    background: var(--c-white);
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
    .preview {
      display: none;
    }
    .grid {
      grid-template-columns: 1fr;
    }
  }
</style>
