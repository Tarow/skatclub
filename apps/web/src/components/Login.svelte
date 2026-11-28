<script lang="ts">
  import type { Card } from '@skat/engine';
  import { api, type Me } from '../lib/api';
  import Brand from './Brand.svelte';
  import Button from './Button.svelte';
  import PlayingCard from './PlayingCard.svelte';

  let { onLogin }: { onLogin: (u: Me) => void } = $props();
  let mode = $state<'login' | 'register'>('login');
  let username = $state('');
  let password = $state('');
  let error = $state<string | null>(null);
  let busy = $state(false);

  const fan: Card[] = ['CJ', 'SJ', 'HJ', 'DJ'];

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      onLogin(await api<Me>(mode === 'login' ? '/api/login' : '/api/register', { username, password }));
    } catch (err) {
      error = (err as Error).message;
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <section class="table" aria-hidden="true">
    <div class="fan">
      {#each fan as c, i (c)}
        <div class="slot" style="--i:{i}"><PlayingCard card={c} size="lg" /></div>
      {/each}
    </div>
  </section>

  <section class="side">
    <Brand />
    <div class="intro">
      <h1>Dein Skatabend, online.</h1>
      <p>Lade deine Runde an einen Tisch. Drei spielen, alle anderen schauen zu, bis sie dran sind. Die Liste führt sich von selbst.</p>
    </div>

    <form onsubmit={submit}>
      <div class="switcher" role="tablist" aria-label="Anmelden oder registrieren">
        <button type="button" role="tab" aria-selected={mode === 'login'} class:on={mode === 'login'} onclick={() => ((mode = 'login'), (error = null))}>Anmelden</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} class:on={mode === 'register'} onclick={() => ((mode = 'register'), (error = null))}>Konto anlegen</button>
      </div>
      <label>
        <span class="field-label">Name</span>
        <input bind:value={username} autocomplete="username" required minlength="2" maxlength="24" />
      </label>
      <label>
        <span class="field-label">Passwort</span>
        <input
          type="password"
          bind:value={password}
          autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          minlength="6"
        />
        {#if mode === 'register'}<span class="hint">Mindestens 6 Zeichen.</span>{/if}
      </label>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <Button type="submit" variant="primary" size="lg" block disabled={busy}>
        {mode === 'login' ? 'Anmelden' : 'Konto anlegen'}
      </Button>
    </form>
  </section>
</main>

<style>
  main {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: 1.15fr 1fr;
  }
  .table {
    position: relative;
    margin: var(--sp-4);
    border-radius: var(--r-xl);
    background:
      radial-gradient(80% 70% at 50% 45%, var(--c-felt-700), var(--c-felt-800) 55%, var(--c-felt-900));
    box-shadow:
      inset 0 0 0 7px var(--c-felt-rim),
      inset 0 0 0 8px rgb(198 166 107 / 0.18);
    display: grid;
    place-items: center;
    overflow: hidden;
  }
  .fan {
    position: relative;
    width: 22rem;
    height: 14rem;
  }
  .slot {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform-origin: 50% 160%;
    transform: translateX(-50%) rotate(calc((var(--i) - 1.5) * 13deg));
    animation: deal var(--dur-4) var(--ease-out) both;
    animation-delay: calc(200ms + var(--i) * 90ms);
  }
  .slot :global(.card) {
    --w: 7.5rem;
  }
  @keyframes deal {
    from {
      opacity: 0;
      transform: translateX(-50%) rotate(0deg) translateY(2rem);
    }
  }
  .side {
    display: grid;
    align-content: center;
    gap: var(--sp-10);
    padding: var(--sp-10) clamp(var(--sp-6), 6vw, var(--sp-14));
    max-width: 34rem;
  }
  .intro {
    display: grid;
    gap: var(--sp-3);
  }
  h1 {
    font-size: var(--fs-3xl);
    font-weight: var(--fw-heavy);
    letter-spacing: var(--tracking-display);
  }
  .intro p {
    color: var(--c-text-2);
    font-size: var(--fs-lg);
    line-height: var(--lh-body);
  }
  form {
    display: grid;
    gap: var(--sp-4);
  }
  .switcher {
    display: grid;
    grid-template-columns: 1fr 1fr;
    padding: 3px;
    border-radius: var(--r-pill);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  .switcher button {
    height: 2.25rem;
    border: 0;
    border-radius: var(--r-pill);
    background: transparent;
    color: var(--c-text-2);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-sm);
    cursor: pointer;
    transition:
      background var(--dur-2),
      color var(--dur-2);
  }
  .switcher button.on {
    background: var(--c-surface-3);
    color: var(--c-text);
  }
  label {
    display: grid;
    gap: var(--sp-2);
  }
  .hint {
    font-size: var(--fs-xs);
    color: var(--c-text-3);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
  @media (max-width: 860px) {
    main {
      grid-template-columns: 1fr;
      grid-template-rows: 15rem auto;
    }
    .fan {
      transform: scale(0.62);
    }
    .side {
      align-content: start;
      gap: var(--sp-8);
      padding-top: var(--sp-6);
    }
    h1 {
      font-size: var(--fs-2xl);
    }
  }
</style>
