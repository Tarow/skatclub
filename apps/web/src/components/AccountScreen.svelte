<script lang="ts">
  import { onMount } from 'svelte';
  import {
    type Account,
    type AuthConfig,
    type Me,
    ago,
    api,
    authErrorText,
    startOidc,
    takeHashFlags,
  } from '../lib/api';
  import { dateFmt } from '../lib/i18n.svelte';
  import { m } from '../paraglide/messages.js';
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

  onMount(async () => {
    const flags = takeHashFlags();
    if (flags.authError) toasts.push('error', authErrorText(flags.authError), 7000);
    cfg = await api('GET /api/config/auth').catch(reportError);
    if (cfg && flags.linked) toasts.push('success', m.acc_linked_toast({ provider: cfg.oidc.providerName }));
  });

  const provider = $derived(cfg?.oidc.providerName ?? 'SSO');
  const onlyOidc = $derived(me.oidc.linked && !me.hasPassword);

  async function saveName(e: SubmitEvent) {
    e.preventDefault();
    if (!profileDirty) return;
    savingName = true;
    try {
      onChange(await api('PATCH /api/account', { displayName: name, email }));
      toasts.push('success', m.acc_saved());
    } catch (err) {
      toasts.push('error', (err as Error).message);
    } finally {
      savingName = false;
    }
  }

  async function unlink() {
    try {
      onChange(await api('DELETE /api/account/oidc'));
      unlinkOpen = false;
      toasts.push('info', m.acc_unlinked_toast({ provider }));
    } catch (err) {
      toasts.push('error', (err as Error).message);
    }
  }
</script>

<section class="account">
  <a class="back" href="#/settings">{m.nav_back_settings()}</a>
  <h1 class="display">{m.acc_title()}</h1>

  <div class="cols">
    <section class="group" aria-labelledby="acc-profile">
      <h2 id="acc-profile">{m.acc_profile()}</h2>
      <div class="panel profile">
        <div class="who">
          <Disc name={me.displayName} tone="you" size={64} />
          <div>
            <strong>{me.displayName}</strong>
            <span>
              {m.acc_since({
                username: me.username,
                date: dateFmt({ month: 'long', year: 'numeric' }).format(me.createdAt),
              })}
            </span>
          </div>
        </div>
        <form class="name" onsubmit={saveName}>
          <label class="field">
            <span class="field-label">{m.field_display_name()}</span>
            <input bind:value={name} required maxlength="40" />
          </label>
          <label class="field">
            <span class="field-label">{m.field_email()}</span>
            <input type="email" bind:value={email} required maxlength="254" autocomplete="email" />
            {#if cfg?.oidc.enabled}<span class="field-hint">{m.acc_email_hint({ provider })}</span>{/if}
          </label>
          {#if profileDirty}
            <Button type="submit" variant="primary" size="sm" disabled={savingName || !name.trim() || !email.trim()}>
              {m.acc_save()}
            </Button>
          {/if}
        </form>
      </div>
    </section>

    <section class="group" aria-labelledby="acc-ways">
      <h2 id="acc-ways">{m.acc_ways()}</h2>
      {#if cfg}
        <div class="panel ways">
          {#if cfg.passwordLoginEnabled}
            <div class="way">
              <div>
                <strong>{m.field_password()}</strong>
                <span>
                  {me.hasPassword
                    ? me.passwordChangedAt
                      ? m.acc_pw_changed({ when: ago(me.passwordChangedAt) })
                      : m.acc_pw_otp()
                    : m.acc_pw_not_set()}
                </span>
              </div>
              <Button size="sm" onclick={() => (pwOpen = true)}>{me.hasPassword ? m.acc_change() : m.acc_set()}</Button>
            </div>
          {/if}
          {#if cfg.oidc.enabled}
            <div class="way">
              <div class="with-icon">
                <KeyIcon size={20} />
                <div>
                  <strong>{provider}</strong>
                  <span>
                    {me.oidc.linked
                      ? me.oidc.email
                        ? m.acc_linked_email({ email: me.oidc.email })
                        : m.acc_linked()
                      : m.acc_not_linked()}
                  </span>
                  {#if me.oidc.linked && (onlyOidc || !cfg.passwordLoginEnabled)}
                    <span class="why">
                      {m.acc_only_way()}{cfg.passwordLoginEnabled ? ` ${m.acc_set_pw_first()}` : ''}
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
                  {m.acc_unlink()}
                </Button>
              {:else}
                <Button size="sm" onclick={() => startOidc('link').catch(reportError)}>{m.acc_link()}</Button>
              {/if}
            </div>
          {/if}
        </div>
        {#if cfg.oidc.enabled}
          <p class="note">
            {m.acc_note({ provider })}
          </p>
        {/if}
      {/if}
      <Button onclick={onLogout}>{m.sign_out()}</Button>
    </section>
  </div>
</section>

<PasswordDialog
  bind:open={pwOpen}
  hasPassword={me.hasPassword}
  onDone={(a) => {
    onChange(a);
    toasts.push('success', m.acc_pw_saved());
  }} />

<Dialog bind:open={unlinkOpen} title={m.acc_unlink_title({ provider })}>
  <p class="confirm">
    {m.acc_unlink_confirm()}
  </p>
  {#snippet footer()}
    <Button onclick={() => (unlinkOpen = false)}>{m.cancel()}</Button>
    <Button variant="primary" onclick={unlink}>{m.acc_unlink()}</Button>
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
