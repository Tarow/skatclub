<script lang="ts">
  import { onMount } from 'svelte';
  import { DISPLAY_NAME_MAX, EMAIL_MAX, PASSWORD_MIN, USERNAME_MAX, USERNAME_MIN } from '@skat/api';
  import { api, type AuthConfig, describeError } from '../../lib/api';
  import { authErrorText, startOidc, takeHashFlags } from '../../lib/oidc';
  import { locale } from '../../lib/i18n.svelte';
  import { go, links, parseRoute } from '../../lib/routes';
  import { toasts } from '../../lib/toast.svelte';
  import { m } from '../../paraglide/messages.js';
  import Brand from '../../components/shell/Brand.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import GuestPill from '../../components/ui/GuestPill.svelte';
  import KeyIcon from '../../components/icons/KeyIcon.svelte';
  import LanguageSwitch from '../../components/ui/LanguageSwitch.svelte';
  import Segmented from '../../components/ui/Segmented.svelte';

  let { onLogin }: { onLogin: () => void } = $props();
  let cfg = $state<AuthConfig | null>(null);
  const opened = parseRoute(location.hash);
  // a shared table link opened while signed out first says what it invites to
  const invited = opened.name === 'table' && !!opened.invite;
  let mode = $state<'login' | 'register' | 'guest' | 'invite'>(invited ? 'invite' : 'login');
  let username = $state('');
  let email = $state('');
  let password = $state('');
  let repeat = $state('');
  let show = $state(false);
  // kept as the thrown error / code so the text follows a language switch
  let error = $state<unknown>(null);
  let oidcError = $state<string | null>(takeHashFlags().authError);
  let busy = $state(false);
  let guestName = $state('');
  let guestCode = $state('');
  let guestError = $state<unknown>(null);
  const GUEST_NAME_MIN = 2;

  onMount(() => {
    api('GET /api/config/auth')
      .then((c) => (cfg = c))
      .catch(
        () =>
          (cfg = {
            registrationEnabled: false,
            passwordLoginEnabled: true,
            guestsEnabled: false,
            oidc: { enabled: false, providerName: '' },
          }),
      );
  });

  const canRegister = $derived(!!cfg?.registrationEnabled && cfg.passwordLoginEnabled);
  const provider = $derived(cfg?.oidc.enabled ? cfg.oidc.providerName : null);
  const mismatch = $derived(mode === 'register' && repeat.length > 0 && repeat !== password);
  $effect(() => {
    void mode;
    error = null;
  });
  $effect(() => {
    if (!canRegister && mode === 'register') mode = 'login';
  });
  $effect(() => {
    if (cfg && !cfg.guestsEnabled && mode === 'guest') mode = 'login';
  });

  async function playAsGuest(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    guestError = null;
    try {
      await api('POST /api/auth/sign-in/anonymous', { name: guestName.trim() });
    } catch (err) {
      guestError = err;
      busy = false;
      return;
    }
    // from an invite link the address already holds the table and its code
    if (mode === 'guest') {
      const code = guestCode.trim();
      if (!code) go(links.lobby);
      else
        await api('GET /api/tables/code/:code', { code }).then(
          ({ id }) => go(links.table(id, code)),
          (err) => (go(links.lobby), toasts.push('error', describeError(err))),
        );
    }
    busy = false;
    onLogin();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (mismatch) return;
    busy = true;
    error = null;
    try {
      if (mode === 'login') await api('POST /api/auth/sign-in/username', { username, password });
      else await api('POST /api/auth/sign-up/email', { username, email, password, locale: locale() });
      onLogin();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<main class="on-table" class:guest={mode === 'guest'} class:invite={mode === 'invite'}>
  <div class="lang"><LanguageSwitch /></div>
  <section class="hero">
    {#if mode === 'guest'}
      <button
        type="button"
        class="back"
        aria-label={m.guest_back()}
        onclick={() => (mode = invited ? 'invite' : 'login')}>
        ‹
      </button>
      <div class="preview" aria-hidden="true">
        <Disc name={guestName.trim()} tone="you" size={96} />
        <p><strong>{guestName.trim() || m.field_guest_name()}</strong><GuestPill /></p>
      </div>
    {:else if mode === 'invite'}
      <div class="brand"><Brand /></div>
      <div class="copy">
        <p class="eyebrow">{m.invite_eyebrow()}</p>
        <p class="display">{m.invite_title()}</p>
      </div>
    {:else}
      <div class="brand"><Brand /></div>
      <div class="art" aria-hidden="true">
        <span class="c big"></span>
        <span class="c r"></span>
        <span class="c w"></span>
        <span class="c y"></span>
      </div>
      {#if mode === 'login'}<div class="discs" aria-hidden="true"><span></span><span></span><span></span></div>{/if}
      {#if mode === 'login'}
        <div class="copy"><p class="display phone" aria-hidden="true">Skatclub</p></div>
      {/if}
    {/if}
  </section>

  <div class="sheet">
    {#if !cfg}
      <p class="foot" aria-busy="true">{m.loading()}</p>
    {:else if mode === 'guest'}
      <h2 class="title">{m.login_as_guest()}</h2>
      {@render guestForm()}
    {:else if mode === 'invite'}
      {@render invite(cfg)}
    {:else}
      {#if mode === 'register'}
        <Segmented
          bind:value={mode}
          label={m.login_mode_label()}
          options={[
            { value: 'login', label: m.login_sign_in() },
            { value: 'register', label: m.login_register() },
          ]} />
      {:else}
        <h2 class="title">{m.login_sign_in()}</h2>
      {/if}
      {#if oidcError}<p class="field-error" role="alert">{authErrorText(oidcError)}</p>{/if}
      {#if provider}
        {@render oidc(provider)}
        {#if cfg.passwordLoginEnabled}
          <div class="or">
            <span></span>{mode === 'login' ? m.login_or_username() : m.login_or_new()}<span></span>
          </div>
        {/if}
      {/if}
      {#if cfg.passwordLoginEnabled}
        {@render form()}
      {/if}
      {#if mode === 'login' && cfg.guestsEnabled && !invited}
        {#if cfg.passwordLoginEnabled || provider}
          <div class="or"><span></span>{m.login_or_guest()}<span></span></div>
        {/if}
        <Button size="lg" variant="outline" block onclick={() => (mode = 'guest')}>{m.login_as_guest()}</Button>
      {/if}
      {#if mode === 'login' && canRegister}{@render registerLink()}{/if}
    {/if}
  </div>
</main>

{#snippet oidc(provider: string)}
  <button class="oidc" type="button" onclick={() => startOidc('login').catch((e) => (error = e))}>
    <KeyIcon />{m.login_with_provider({ provider })}
  </button>
{/snippet}

{#snippet registerLink()}
  <p class="foot">
    <button type="button" class="to-register" onclick={() => (mode = 'register')}>{m.login_register()}</button>
  </p>
{/snippet}

{#snippet invite(c: AuthConfig)}
  {#if oidcError}<p class="field-error" role="alert">{authErrorText(oidcError)}</p>{/if}
  {#if c.guestsEnabled}
    {@render guestForm()}
    {#if c.passwordLoginEnabled || provider}
      <div class="or"><span></span>{m.invite_or_account()}<span></span></div>
      <Button
        size="lg"
        block
        onclick={() => (provider && !c.passwordLoginEnabled ? startOidc('login') : (mode = 'login'))}>
        {m.invite_sign_in()}
      </Button>
    {/if}
  {:else}
    <h2 class="title">{m.invite_sign_in_title()}</h2>
    {#if provider}{@render oidc(provider)}{/if}
    {#if c.passwordLoginEnabled}
      <Button variant="primary" size="lg" block onclick={() => (mode = 'login')}>{m.invite_with_username()}</Button>
    {/if}
  {/if}
  {#if canRegister}{@render registerLink()}{/if}
{/snippet}

{#snippet guestForm()}
  <form class="form" onsubmit={playAsGuest}>
    <label class="field">
      <span class="field-label">{m.field_guest_name()}</span>
      <input
        bind:value={guestName}
        autocomplete="nickname"
        required
        minlength={GUEST_NAME_MIN}
        maxlength={DISPLAY_NAME_MAX}
        aria-invalid={!!guestError}
        aria-describedby={guestError ? 'guest-error' : mode === 'guest' ? 'guest-hint' : undefined} />
      {#if guestError}
        <span class="field-error" id="guest-error" role="alert">{describeError(guestError)}</span>
      {:else if mode === 'guest'}
        <span class="field-hint" id="guest-hint">{m.guest_name_hint()}</span>
      {/if}
    </label>
    {#if mode === 'guest'}
      <label class="field">
        <span class="field-label">{m.guest_code()}</span>
        <input
          class="code"
          bind:value={guestCode}
          autocomplete="off"
          autocapitalize="characters"
          placeholder={m.lobby_code_placeholder()}
          aria-describedby="code-hint" />
        <span class="field-hint" id="code-hint">{m.guest_code_hint()}</span>
      </label>
    {/if}
    <Button type="submit" variant="primary" size="lg" block disabled={busy || guestName.trim().length < GUEST_NAME_MIN}>
      {mode === 'guest' ? m.guest_continue() : m.invite_join_guest()}
    </Button>
    {#if mode === 'guest'}<p class="foot">{m.guest_note()}</p>{/if}
  </form>
{/snippet}

{#snippet form()}
  <form class="form" onsubmit={submit}>
    <label class="field">
      <span class="field-label">{m.field_username()}</span>
      <input
        bind:value={username}
        autocomplete="username"
        required
        minlength={USERNAME_MIN}
        maxlength={mode === 'register' ? DISPLAY_NAME_MAX : USERNAME_MAX}
        aria-invalid={!!error}
        aria-describedby={error ? 'login-error' : undefined} />
      {#if error}<span class="field-error" id="login-error" role="alert">{describeError(error)}</span>{/if}
    </label>
    {#if mode === 'register'}
      <label class="field">
        <span class="field-label">{m.field_email()}</span>
        <input type="email" bind:value={email} autocomplete="email" required maxlength={EMAIL_MAX} />
      </label>
    {/if}
    <label class="field">
      <span class="field-label" id="pw-label">{m.field_password()}</span>
      <span class="pw">
        <!-- named by its label text only; the label also wraps the show/hide button -->
        <input
          aria-labelledby="pw-label"
          type={show ? 'text' : 'password'}
          bind:value={password}
          autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          minlength={mode === 'register' ? PASSWORD_MIN : undefined} />
        <button type="button" class="show" aria-pressed={show} onclick={() => (show = !show)}>
          {show ? m.password_hide() : m.password_show()}
        </button>
      </span>
      {#if mode === 'register'}<span class="field-hint">{m.password_min()}</span>{/if}
    </label>
    {#if mode === 'register'}
      <label class="field">
        <span class="field-label">{m.field_password_repeat()}</span>
        <input
          type={show ? 'text' : 'password'}
          bind:value={repeat}
          autocomplete="new-password"
          required
          aria-invalid={mismatch} />
        {#if mismatch}<span class="field-error">{m.password_mismatch()}</span>{/if}
      </label>
    {/if}
    <Button type="submit" variant="primary" size="lg" block disabled={busy || mismatch}>
      {mode === 'login' ? m.login_sign_in() : m.login_create()}
    </Button>
  </form>
{/snippet}

<style>
  main {
    position: relative;
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 1fr 520px;
    background: var(--paper);
  }
  .hero {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: var(--sp-14);
    background: var(--table);
    color: var(--onTable);
    --brand-disc: var(--felt);
  }
  .brand,
  .copy {
    position: relative;
  }
  .lang {
    position: absolute;
    z-index: 1;
    top: 28px;
    right: 32px;
  }
  .art .c {
    position: absolute;
    border-radius: 50%;
    width: 96px;
    height: 96px;
    border: 3px solid var(--line);
  }
  .art .big {
    right: -120px;
    top: 120px;
    width: 520px;
    height: 520px;
    border: 0;
    background: var(--felt);
  }
  .art .r {
    right: 300px;
    top: 330px;
    background: var(--player1);
  }
  .art .w {
    right: 20px;
    top: 190px;
    background: var(--surface);
  }
  .art .y {
    right: 120px;
    top: 560px;
    background: var(--you);
  }
  .discs {
    display: none;
  }
  .copy {
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-width: 440px;
  }
  .copy .display {
    font-size: 2.875rem;
    font-stretch: var(--wdth-display);
    line-height: 0.95;
  }
  .phone {
    display: none;
  }
  .sheet {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: var(--sp-4);
    padding: var(--sp-14);
    color: var(--ink);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--focus);
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: inherit;
  }
  .title {
    font-size: 2rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: 110%;
  }
  .oidc {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: var(--btn-h-lg);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-pill);
    background: var(--surface);
    color: var(--ink);
    font-size: var(--fs-lg);
    font-family: inherit;
    font-weight: 800;
    text-decoration: none;
    cursor: pointer;
  }
  .oidc:active {
    transform: translateY(1px);
  }
  .or {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
  }
  .or span {
    flex: 1;
    height: 1.5px;
    background: var(--switch-off);
  }
  .pw {
    position: relative;
    display: block;
  }
  .pw input {
    padding-right: 7rem;
  }
  .show {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    height: 40px;
    padding: 0 12px;
    border: 0;
    border-radius: calc(20px * var(--radius-scale));
    background: var(--selected);
    font-size: var(--fs-sm);
    font-weight: 700;
    cursor: pointer;
  }
  .foot {
    font-size: 0.875rem;
    font-weight: 600;
    line-height: 1.5;
    color: var(--muted);
  }
  .code {
    letter-spacing: 0.06em;
  }
  .back {
    display: grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding-bottom: 3px;
    border: 0;
    border-radius: 50%;
    background: var(--surface);
    color: var(--ink);
    font-family: var(--font-display);
    font-size: 1.375rem;
    font-weight: 900;
    line-height: 1;
    cursor: pointer;
  }
  .preview {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }
  .preview p {
    display: flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
  }
  .preview strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 1.25rem;
    font-weight: 800;
  }
  .guest .hero {
    justify-content: flex-start;
  }
  .invite .copy {
    gap: 4px;
  }
  .eyebrow {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--tableMuted);
  }
  .to-register {
    padding: 0;
    border: 0;
    background: none;
    color: var(--ink);
    font: inherit;
    font-weight: 800;
    text-decoration: underline;
    cursor: pointer;
  }

  @media (max-width: 900px) {
    main {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr auto;
      background: var(--table);
    }
    .hero {
      justify-content: center;
      gap: 14px;
      padding: calc(env(safe-area-inset-top) + var(--sp-8)) var(--sp-7) var(--sp-8);
    }
    .brand,
    .art {
      display: none;
    }
    .invite .hero {
      justify-content: flex-start;
    }
    .invite .brand {
      display: block;
      --brand-disc: var(--felt);
    }
    .invite .copy {
      flex: 1;
      justify-content: center;
    }
    .invite .copy .display {
      font-size: 1.875rem;
      line-height: 1.05;
    }
    .guest .hero {
      padding-top: calc(env(safe-area-inset-top) + var(--sp-2));
    }
    /* on the table-coloured hero the pill is outlined in --onTable */
    .lang {
      top: calc(env(safe-area-inset-top) + 8px);
      right: 20px;
      --ls-frame: var(--onTable);
      --ls-bg: transparent;
      --ls-fg: var(--onTable);
      --ls-on-bg: var(--surface);
      --ls-on-fg: var(--ink);
    }
    .phone {
      display: block;
    }
    .discs {
      display: flex;
    }
    .discs span {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      border: 3px solid var(--line);
    }
    .discs span:nth-child(1) {
      background: var(--felt);
      border-color: var(--onTable);
    }
    .discs span:nth-child(2) {
      margin-left: -20px;
      background: var(--you);
    }
    .discs span:nth-child(3) {
      margin-left: -20px;
      background: var(--player1);
    }
    .foot {
      text-align: center;
    }
    .sheet {
      gap: 14px;
      padding: var(--sp-5) var(--sp-5) calc(env(safe-area-inset-bottom) + var(--sp-4));
      border-radius: calc(32px * var(--radius-scale)) calc(32px * var(--radius-scale)) 0 0;
      background: var(--paper);
    }
  }
</style>
