<script lang="ts">
  import { DEFAULT_OIDC_PROVIDER_NAME, DISPLAY_NAME_MAX, EMAIL_MAX } from '@skat/api';
  import { onMount } from 'svelte';
  import { type Account, type AuthConfig, type Me, api } from '../../lib/api';
  import { ago, dateFmt } from '../../lib/format';
  import { authErrorText, oidcLinkText, startOidc, takeHashFlags } from '../../lib/oidc';
  import { m } from '../../paraglide/messages.js';
  import { reportError, toasts } from '../../lib/toast.svelte';
  import Button from '../../components/ui/Button.svelte';
  import PageHead from '../../components/ui/PageHead.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import KeyIcon from '../../components/icons/KeyIcon.svelte';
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

  const provider = $derived(cfg?.oidc.providerName ?? DEFAULT_OIDC_PROVIDER_NAME);
  const onlyOidc = $derived(me.oidc.linked && !me.hasPassword);
  const unlinkBlocked = $derived(onlyOidc || !cfg?.passwordLoginEnabled);

  function passwordText(): string {
    if (!me.hasPassword) return m.acc_pw_not_set();
    return me.passwordChangedAt ? m.acc_pw_changed({ when: ago(me.passwordChangedAt) }) : m.acc_pw_otp();
  }

  async function saveName(e: SubmitEvent) {
    e.preventDefault();
    if (!profileDirty) return;
    savingName = true;
    try {
      onChange(await api('PATCH /api/account', { displayName: name, email }));
      toasts.push('success', m.acc_saved());
    } catch (err) {
      reportError(err);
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
      reportError(err);
    }
  }
</script>

<section class="account">
  <PageHead title={m.acc_title()} />

  <div class="cols">
    <section class="group" aria-labelledby="acc-profile">
      <h2 id="acc-profile">{m.acc_profile()}</h2>
      <div class="panel profile">
        <div class="who">
          <Disc name={me.displayName} tone="you" size={56} />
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
            <input bind:value={name} required maxlength={DISPLAY_NAME_MAX} />
          </label>
          <label class="field">
            <span class="field-label">{m.field_email()}</span>
            <input type="email" bind:value={email} required maxlength={EMAIL_MAX} autocomplete="email" />
          </label>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!profileDirty || savingName || !name.trim() || !email.trim()}>
            {m.acc_save()}
          </Button>
        </form>
      </div>
    </section>

    <section class="group" aria-labelledby="acc-ways">
      <h2 id="acc-ways">{m.acc_ways()}</h2>
      {#if cfg}
        <div class="panel ways">
          {#if cfg.passwordLoginEnabled}
            <div class="way">
              <div class="with-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                  <rect
                    x="3"
                    y="7"
                    width="18"
                    height="10"
                    rx="5"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.5" />
                  <circle cx="8" cy="12" r="1.6" fill="currentColor" />
                  <circle cx="12" cy="12" r="1.6" fill="currentColor" />
                  <circle cx="16" cy="12" r="1.6" fill="currentColor" />
                </svg>
                <div>
                  <strong>{m.field_password()}</strong>
                  <span>{passwordText()}</span>
                </div>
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
                  <span>{oidcLinkText(me.oidc)}</span>
                  {#if me.oidc.linked && unlinkBlocked}
                    <span class="why">
                      {m.acc_only_way()}{cfg.passwordLoginEnabled ? ` ${m.acc_set_pw_first()}` : ''}
                    </span>
                  {/if}
                </div>
              </div>
              {#if me.oidc.linked}
                <Button
                  size="sm"
                  variant={unlinkBlocked ? 'dashed' : 'secondary'}
                  disabled={unlinkBlocked}
                  onclick={() => (unlinkOpen = true)}>
                  {m.acc_unlink()}
                </Button>
              {:else}
                <Button size="sm" onclick={() => startOidc('link').catch(reportError)}>{m.acc_link()}</Button>
              {/if}
            </div>
          {/if}
        </div>
      {/if}
      <span class="spacer"></span>
      <button type="button" class="sign-out" onclick={onLogout}>{m.sign_out()}</button>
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
  @import '../../styles/breakpoints.css';

  .sign-out {
    align-self: flex-start;
    min-height: var(--tap);
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: underline;
    cursor: pointer;
  }
  .account {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-height: calc(100dvh - 72px - var(--sp-1) - var(--sp-10));
  }
  .cols {
    flex: 1;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: var(--sp-10);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .group:first-child {
    align-self: start;
  }
  .spacer {
    flex: 1;
  }
  h2 {
    padding: 0 4px;
    font-size: var(--fs-lg);
    font-weight: 900;
  }
  .profile {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 16px;
  }
  .profile :global(.btn) {
    align-self: flex-start;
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
    font-size: 1.375rem;
    line-height: 1.1;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: 110%;
  }
  .who span,
  .way span {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .name {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .ways {
    padding: 2px 16px;
  }
  .way {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 0;
  }
  .way :global(.btn) {
    flex: none;
    font-size: var(--fs-sm);
  }
  .way + .way {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .way strong {
    font-size: 1rem;
    font-weight: 800;
  }
  .way > .with-icon {
    flex-direction: row;
    align-items: flex-start;
    gap: 10px;
  }
  .with-icon > :global(svg) {
    flex: none;
    margin-top: 1px;
  }
  .way .why {
    color: var(--muted2);
    font-weight: 600;
  }
  .confirm {
    font-size: var(--fs-md);
    line-height: 1.45;
    color: var(--muted);
  }
  .group > :global(.btn:last-child) {
    align-self: flex-start;
  }

  @media (--single-column) {
    .account {
      gap: 12px;
      max-width: 36rem;
    }
    .cols {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr;
      gap: 20px;
    }
    #acc-profile {
      display: none;
    }
    .profile :global(.btn) {
      align-self: stretch;
      height: var(--btn-h);
      border-radius: calc(var(--btn-h) / 2 * var(--radius-scale));
      font-size: 1rem;
    }
    .sign-out {
      align-self: center;
    }
  }
  @media (--phone) {
    .account {
      min-height: calc(100dvh - 2 * var(--sp-4) - env(safe-area-inset-top));
    }
  }
</style>
