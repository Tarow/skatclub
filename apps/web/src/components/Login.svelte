<script lang="ts">
  import { api, type Me } from '../lib/api';
  import PlayingCard from './PlayingCard.svelte';

  let { onLogin }: { onLogin: (u: Me) => void } = $props();
  let mode = $state<'login' | 'register'>('login');
  let username = $state('');
  let password = $state('');
  let error = $state<string | null>(null);
  let busy = $state(false);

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
  <div class="fan" aria-hidden="true">
    <PlayingCard card="CJ" />
    <PlayingCard card="SJ" />
    <PlayingCard card="HJ" />
    <PlayingCard card="DJ" />
  </div>
  <h1>Skat am Stammtisch</h1>
  <p class="lede">Drei spielen, alle anderen schauen zu, bis sie an der Reihe sind. Jeder Verlust kommt auf den Block.</p>

  <form onsubmit={submit}>
    <label>
      Name
      <input bind:value={username} autocomplete="username" required minlength="2" maxlength="24" />
    </label>
    <label>
      Passwort
      <input
        type="password"
        bind:value={password}
        autocomplete={mode === 'login' ? 'current-password' : 'new-password'}
        required
        minlength="6"
      />
    </label>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <button type="submit" disabled={busy}>{mode === 'login' ? 'Anmelden' : 'Konto anlegen'}</button>
    <button type="button" class="link" onclick={() => (mode = mode === 'login' ? 'register' : 'login')}>
      {mode === 'login' ? 'Noch kein Konto? Registrieren' : 'Schon ein Konto? Anmelden'}
    </button>
  </form>
</main>

<style>
  main {
    min-height: 100vh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 1.2rem;
    padding: 2rem 1rem;
    color: var(--paper);
    background: radial-gradient(ellipse at 50% 30%, var(--baize) 0%, var(--baize-deep) 70%);
  }
  .fan {
    display: flex;
    margin-bottom: 0.5rem;
  }
  .fan :global(.card) {
    margin-left: -1.6rem;
    transform-origin: 50% 120%;
  }
  .fan :global(.card:nth-child(1)) { transform: rotate(-15deg); margin-left: 0; }
  .fan :global(.card:nth-child(2)) { transform: rotate(-5deg); }
  .fan :global(.card:nth-child(3)) { transform: rotate(5deg); }
  .fan :global(.card:nth-child(4)) { transform: rotate(15deg); }
  h1 {
    font-size: clamp(2.2rem, 6vw, 3.4rem);
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .lede {
    margin: 0;
    max-width: 34ch;
    text-align: center;
    color: #cfe0d8;
    line-height: 1.45;
  }
  form {
    display: grid;
    gap: 0.8rem;
    width: min(22rem, 90vw);
    background: var(--paper);
    color: var(--text);
    padding: 1.4rem;
    border-radius: 14px;
  }
  label {
    display: grid;
    gap: 0.3rem;
    font-weight: 600;
    font-size: 0.95rem;
  }
  .link {
    background: none;
    color: var(--ink);
    font-weight: 400;
    padding: 0.2rem;
  }
  .link:hover:not(:disabled) {
    background: none;
    text-decoration: underline;
  }
  .error {
    margin: 0;
    color: var(--ink-red);
  }
</style>
