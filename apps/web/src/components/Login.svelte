<script lang="ts">
  import { onMount } from 'svelte';
  import { api, type AuthConfig, takeHashFlags } from '../lib/api';
  import Brand from './Brand.svelte';
  import Button from './Button.svelte';
  import KeyIcon from './KeyIcon.svelte';
  import Segmented from './Segmented.svelte';

  let { onLogin }: { onLogin: () => void } = $props();
  let cfg = $state<AuthConfig | null>(null);
  let mode = $state<'login' | 'register'>('login');
  let username = $state('');
  let email = $state('');
  let password = $state('');
  let repeat = $state('');
  let show = $state(false);
  let error = $state<string | null>(null);
  let oidcError = $state<string | null>(takeHashFlags().authError);
  let busy = $state(false);

  onMount(() => {
    api<AuthConfig>('/api/auth/config')
      .then((c) => (cfg = c))
      .catch(
        () =>
          (cfg = {
            registrationEnabled: false,
            passwordLoginEnabled: true,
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
    if (!canRegister) mode = 'login';
  });

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (mismatch) return;
    busy = true;
    error = null;
    try {
      await api(
        mode === 'login' ? '/api/login' : '/api/register',
        mode === 'login' ? { username, password } : { username, email, password },
      );
      onLogin();
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<main class="on-cobalt">
  <section class="hero">
    <div class="brand"><Brand /></div>
    <div class="art" aria-hidden="true">
      <span class="c big"></span>
      <span class="c r"></span>
      <span class="c w"></span>
      <span class="c y"></span>
    </div>
    <div class="discs" aria-hidden="true"><span></span><span></span><span></span></div>
    <div class="copy">
      <h1 class="display">
        <span class="phone">Skatclub</span>
        <span class="desk">{canRegister ? 'Deine Runde wartet.' : 'Willkommen zurück.'}</span>
      </h1>
      <p>
        <span class="phone">Skat mit deiner Runde, wann immer ihr wollt.</span>
        <span class="desk">
          {#if canRegister}
            Leg ein Konto an, dann kannst du mit einem Link dem Tisch deiner Runde beitreten.
          {:else if provider && cfg?.passwordLoginEnabled}
            Melde dich mit {provider} oder mit Benutzername und Passwort an.
          {:else if provider}
            Melde dich mit {provider} an.
          {:else}
            Melde dich mit Benutzername und Passwort an.
          {/if}
        </span>
      </p>
    </div>
  </section>

  <div class="sheet">
    {#if !cfg}
      <p class="foot" aria-busy="true">Lädt …</p>
    {:else}
      {#if canRegister}
        <Segmented
          bind:value={mode}
          label="Anmelden oder registrieren"
          options={[
            { value: 'login', label: 'Anmelden' },
            { value: 'register', label: 'Registrieren' },
          ]} />
      {:else}
        <h2 class="title">Anmelden</h2>
      {/if}
      {#if oidcError}<p class="field-error" role="alert">{oidcError}</p>{/if}
      {#if provider}
        <a class="oidc" href="/api/auth/oidc/start"><KeyIcon />Mit {provider} anmelden</a>
        {#if cfg.passwordLoginEnabled}
          <div class="or">
            <span></span>{mode === 'login' ? 'oder mit Benutzername' : 'oder neues Konto'}<span></span>
          </div>
        {/if}
      {/if}
      {#if cfg.passwordLoginEnabled}
        {@render form()}
      {/if}
      {#if mode === 'login'}
        <p class="foot">
          {canRegister ? 'Passwort vergessen?' : 'Noch kein Konto oder Passwort vergessen?'} Frag den Admin deiner Runde.
        </p>
      {/if}
    {/if}
  </div>
</main>

{#snippet form()}
  <form class="form" onsubmit={submit}>
    <label class="field">
      <span class="field-label">Benutzername</span>
      <input
        bind:value={username}
        autocomplete="username"
        required
        minlength="2"
        maxlength="24"
        aria-invalid={!!error}
        aria-describedby={error ? 'login-error' : undefined} />
      {#if error}<span class="field-error" id="login-error" role="alert">{error}</span>{/if}
    </label>
    {#if mode === 'register'}
      <label class="field">
        <span class="field-label">E-Mail</span>
        <input type="email" bind:value={email} autocomplete="email" required maxlength="254" />
        {#if provider}<span class="field-hint desk-hint">Darüber verknüpfen wir später auch {provider}.</span>{/if}
      </label>
    {/if}
    <label class="field">
      <span class="field-label" id="pw-label">Passwort</span>
      <span class="pw">
        <!-- named by its label text only; the label also wraps the show/hide button -->
        <input
          aria-labelledby="pw-label"
          type={show ? 'text' : 'password'}
          bind:value={password}
          autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          minlength={mode === 'register' ? 8 : undefined} />
        <button type="button" class="show" aria-pressed={show} onclick={() => (show = !show)}>
          {show ? 'verbergen' : 'zeigen'}
        </button>
      </span>
      {#if mode === 'register'}<span class="field-hint">Mindestens 8 Zeichen</span>{/if}
    </label>
    {#if mode === 'register'}
      <label class="field">
        <span class="field-label">Passwort wiederholen</span>
        <input
          type={show ? 'text' : 'password'}
          bind:value={repeat}
          autocomplete="new-password"
          required
          aria-invalid={mismatch} />
        {#if mismatch}<span class="field-error">Die Passwörter sind nicht gleich.</span>{/if}
      </label>
    {/if}
    <Button type="submit" variant="primary" size="lg" block disabled={busy || mismatch}>
      {mode === 'login' ? 'Anmelden' : 'Konto anlegen'}
    </Button>
  </form>
{/snippet}

<style>
  main {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 1fr 520px;
    background: var(--c-cream);
  }
  .hero {
    position: relative;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: var(--sp-14);
    background: var(--c-cobalt);
    color: var(--c-on-cobalt);
    --brand-disc: var(--c-table);
  }
  .brand,
  .copy {
    position: relative;
  }
  .art .c {
    position: absolute;
    border-radius: 50%;
    width: 96px;
    height: 96px;
    border: 3px solid var(--c-ink);
  }
  .art .big {
    right: -120px;
    top: 120px;
    width: 520px;
    height: 520px;
    border: 0;
    background: var(--c-table);
  }
  .art .r {
    right: 300px;
    top: 330px;
    background: var(--c-tomato);
  }
  .art .w {
    right: 20px;
    top: 190px;
    background: var(--c-white);
  }
  .art .y {
    right: 120px;
    top: 560px;
    background: var(--c-you);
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
  h1 {
    font-size: 4rem;
    line-height: 0.95;
  }
  .copy p {
    font-size: 1.125rem;
    line-height: 1.5;
    color: var(--c-on-cobalt-2);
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
    color: var(--c-ink);
  }
  .sheet :global(:focus-visible) {
    outline-color: var(--c-cobalt);
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: inherit;
  }
  .title {
    font-size: 2rem;
    font-weight: 900;
    font-stretch: 110%;
  }
  .oidc {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: var(--btn-h-lg);
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-pill);
    background: var(--c-white);
    color: var(--c-ink);
    font-size: var(--fs-lg);
    font-weight: 800;
    text-decoration: none;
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
    color: var(--c-muted);
  }
  .or span {
    flex: 1;
    height: 1.5px;
    background: var(--c-switch-off);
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
    border-radius: 20px;
    background: var(--c-chip);
    font-size: var(--fs-sm);
    font-weight: 700;
    cursor: pointer;
  }
  .foot {
    text-align: center;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--c-muted);
  }

  @media (max-width: 900px) {
    main {
      grid-template-columns: 1fr;
      grid-template-rows: 1fr auto;
      background: var(--c-cobalt);
    }
    .hero {
      justify-content: center;
      gap: 14px;
      padding: calc(env(safe-area-inset-top) + var(--sp-8)) var(--sp-7) var(--sp-8);
    }
    .brand,
    .art,
    .desk {
      display: none;
    }
    .phone {
      display: inline;
    }
    .desk-hint {
      display: none;
    }
    .discs {
      display: flex;
    }
    .discs span {
      width: 64px;
      height: 64px;
      border-radius: 50%;
      border: 3px solid var(--c-ink);
    }
    .discs span:nth-child(1) {
      background: var(--c-table);
      border-color: var(--c-white);
    }
    .discs span:nth-child(2) {
      margin-left: -20px;
      background: var(--c-you);
    }
    .discs span:nth-child(3) {
      margin-left: -20px;
      background: var(--c-tomato);
    }
    h1 {
      font-size: var(--fs-hero);
    }
    .copy p {
      font-size: var(--fs-lg);
      line-height: 1.4;
    }
    .sheet {
      gap: 14px;
      padding: var(--sp-5) var(--sp-5) calc(env(safe-area-inset-bottom) + var(--sp-4));
      border-radius: 32px 32px 0 0;
      background: var(--c-cream);
    }
  }
</style>
