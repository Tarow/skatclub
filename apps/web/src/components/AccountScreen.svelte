<script lang="ts">
  import { onMount } from 'svelte';
  import { type Account, type AuthConfig, type Me, ago, api, takeHashFlags } from '../lib/api';
  import { reportError, toasts } from '../lib/toast.svelte';
  import Button from './Button.svelte';
  import Dialog from './Dialog.svelte';
  import Disc from './Disc.svelte';
  import KeyIcon from './KeyIcon.svelte';
  import PasswordDialog from './PasswordDialog.svelte';

  let { me, onChange, onLogout }: { me: Me; onChange: (a: Account) => void; onLogout: () => void } = $props();

  let cfg = $state<AuthConfig | null>(null);
  let name = $state('');
  let email = $state('');
  $effect.pre(() => {
    name = me.displayName;
    email = me.email;
  });
  const profileDirty = $derived(name.trim() !== me.displayName || email.trim().toLowerCase() !== me.email);
  let savingName = $state(false);
  let pwOpen = $state(false);
  let unlinkOpen = $state(false);
  const since = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });

  onMount(async () => {
    const flags = takeHashFlags();
    if (flags.authError) toasts.push('error', flags.authError, 7000);
    cfg = await api<AuthConfig>('/api/auth/config').catch(reportError);
    if (cfg && flags.linked) toasts.push('success', `${cfg.oidc.providerName} verknüpft`);
  });

  const provider = $derived(cfg?.oidc.providerName ?? 'SSO');
  const onlyOidc = $derived(me.oidc.linked && !me.hasPassword);

  async function saveName(e: SubmitEvent) {
    e.preventDefault();
    if (!profileDirty) return;
    savingName = true;
    try {
      onChange(await api<Account>('/api/account', { displayName: name, email }, 'PATCH'));
      toasts.push('success', 'Profil gesichert');
    } catch (err) {
      toasts.push('error', (err as Error).message);
    } finally {
      savingName = false;
    }
  }

  async function unlink() {
    try {
      onChange(await api<Account>('/api/account/oidc', {}, 'DELETE'));
      unlinkOpen = false;
      toasts.push('info', `${provider} getrennt`);
    } catch (err) {
      toasts.push('error', (err as Error).message);
    }
  }
</script>

<section class="account">
  <a class="back" href="#/settings">‹ Einstellungen</a>
  <h1 class="display">Mein Konto</h1>

  <div class="cols">
    <section class="group" aria-labelledby="acc-profile">
      <h2 id="acc-profile">Profil</h2>
      <div class="panel profile">
        <div class="who">
          <Disc name={me.displayName} tone="you" size={64} />
          <div>
            <strong>{me.displayName}</strong>
            <span>@{me.username} · seit {since.format(me.createdAt)}</span>
          </div>
        </div>
        <form class="name" onsubmit={saveName}>
          <label class="field">
            <span class="field-label">Anzeigename</span>
            <input bind:value={name} required maxlength="40" />
          </label>
          <label class="field">
            <span class="field-label">E-Mail</span>
            <input type="email" bind:value={email} required maxlength="254" autocomplete="email" />
            {#if cfg?.oidc.enabled}<span class="field-hint">Darüber wird dein {provider}-Konto zugeordnet.</span>{/if}
          </label>
          {#if profileDirty}
            <Button type="submit" variant="primary" size="sm" disabled={savingName || !name.trim() || !email.trim()}>
              Sichern
            </Button>
          {/if}
        </form>
      </div>
    </section>

    <section class="group" aria-labelledby="acc-ways">
      <h2 id="acc-ways">Anmeldewege</h2>
      {#if cfg}
        <div class="panel ways">
          {#if cfg.passwordLoginEnabled}
            <div class="way">
              <div>
                <strong>Passwort</strong>
                <span>
                  {me.hasPassword
                    ? `gesetzt · ${me.passwordChangedAt ? `${ago(me.passwordChangedAt)} geändert` : 'Einmal-Passwort'}`
                    : 'nicht gesetzt'}
                </span>
              </div>
              <Button size="sm" onclick={() => (pwOpen = true)}>{me.hasPassword ? 'Ändern' : 'Setzen'}</Button>
            </div>
          {/if}
          {#if cfg.oidc.enabled}
            <div class="way">
              <div class="with-icon">
                <KeyIcon size={20} />
                <div>
                  <strong>{provider}</strong>
                  <span>
                    {me.oidc.linked ? `verknüpft${me.oidc.email ? ` · ${me.oidc.email}` : ''}` : 'nicht verknüpft'}
                  </span>
                  {#if me.oidc.linked && (onlyOidc || !cfg.passwordLoginEnabled)}
                    <span class="why">
                      Dein einziger Anmeldeweg.{cfg.passwordLoginEnabled ? ' Setz erst ein Passwort.' : ''}
                    </span>
                  {/if}
                </div>
              </div>
              {#if me.oidc.linked}
                <Button
                  size="sm"
                  variant={onlyOidc || !cfg.passwordLoginEnabled ? 'dashed' : 'secondary'}
                  disabled={onlyOidc || !cfg.passwordLoginEnabled}
                  onclick={() => (unlinkOpen = true)}>
                  Trennen
                </Button>
              {:else}
                <Button size="sm" href="/api/auth/oidc/start?mode=link">Verknüpfen</Button>
              {/if}
            </div>
          {/if}
        </div>
        {#if cfg.oidc.enabled}
          <p class="note">
            Du brauchst mindestens einen Anmeldeweg. {provider} wird über deine E-Mail-Adresse zugeordnet.
          </p>
        {/if}
      {/if}
      <Button onclick={onLogout}>Abmelden</Button>
    </section>
  </div>
</section>

<PasswordDialog
  bind:open={pwOpen}
  hasPassword={me.hasPassword}
  onDone={(a) => {
    onChange(a);
    toasts.push('success', 'Passwort gesichert');
  }} />

<Dialog bind:open={unlinkOpen} title="{provider} trennen?">
  <p class="confirm">
    Danach meldest du dich nur noch mit Benutzername und Passwort an. Verknüpfen kannst du jederzeit wieder.
  </p>
  {#snippet footer()}
    <Button onclick={() => (unlinkOpen = false)}>Abbrechen</Button>
    <Button variant="primary" onclick={unlink}>Trennen</Button>
  {/snippet}
</Dialog>

<style>
  .account {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .back {
    align-self: flex-start;
    font-weight: 700;
    color: var(--c-muted);
    text-decoration: none;
  }
  h1 {
    font-size: var(--fs-4xl);
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--sp-10);
    align-items: start;
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  h2 {
    font-size: var(--fs-xl);
    font-weight: 900;
  }
  .profile {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: 20px;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .who div,
  .way > div,
  .with-icon > div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .who strong {
    font-size: var(--fs-2xl);
    font-weight: 900;
    font-stretch: 110%;
  }
  .who span,
  .way span {
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }
  .name {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .name :global(.btn) {
    align-self: flex-end;
  }
  .ways {
    padding: 2px 20px;
  }
  .way {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 14px 0;
  }
  .way + .way {
    border-top: 1.5px solid var(--c-line);
  }
  .way strong {
    font-size: var(--fs-lg);
    font-weight: 800;
  }
  .way > .with-icon {
    flex-direction: row;
    align-items: center;
    gap: 10px;
  }
  .way .why {
    color: var(--c-text-2);
    font-weight: 600;
  }
  .note,
  .confirm {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--c-muted);
  }
  .confirm {
    font-size: var(--fs-md);
  }
  .group > :global(.btn:last-child) {
    align-self: flex-start;
  }

  @media (max-width: 1000px) {
    .account {
      gap: 12px;
      max-width: 36rem;
    }
    .cols {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    h2 {
      display: none;
    }
    .group > :global(.btn:last-child) {
      align-self: stretch;
    }
  }
  @media (max-width: 760px) {
    h1 {
      font-size: 2.25rem;
    }
  }
</style>
