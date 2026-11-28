<script lang="ts">
  import type { Suit } from '@skat/engine';
  import { onMount } from 'svelte';
  import { api, type Me } from '../lib/api';
  import { gameName } from '../lib/deck';
  import { settings } from '../lib/settings.svelte';
  import Avatar from './Avatar.svelte';
  import SuitIcon from './SuitIcon.svelte';

  let { userId, me }: { userId: number; me: Me } = $props();

  interface Stats {
    user: { id: number; username: string; createdAt: number };
    summary: {
      handsPlayed: number;
      declarerGames: number;
      declarerWins: number;
      defenderGames: number;
      defenderWins: number;
      ramschHands: number;
      ramschLosses: number;
      kontraGiven: number;
      totalDelta: number;
      worstHand: number;
      avgDeclarerPoints: number | null;
      tables: number;
    };
    byGame: { game: string; games: number; wins: number }[];
    recent: {
      tableName: string;
      tableId: number;
      handNo: number;
      kind: 'game' | 'ramsch' | 'passed';
      game: string | null;
      role: string;
      won: number | null;
      value: number | null;
      delta: number;
      endedAt: number;
    }[];
  }

  let data = $state<Stats | null>(null);
  let error = $state<string | null>(null);
  onMount(() => {
    api<Stats>(`/api/users/${userId}/stats`)
      .then((d) => (data = d))
      .catch((e) => (error = (e as Error).message));
  });

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '–');
  const label = (game: string | null) => {
    if (!game) return '–';
    if (['C', 'S', 'H', 'D'].includes(game)) return gameName({ kind: 'suit', trump: game as Suit }, settings.deck);
    return gameName({ kind: game as 'grand' }, settings.deck);
  };
  const ROLE: Record<string, string> = { declarer: 'Alleinspieler', defender: 'Gegenspieler', ramsch: 'Ramsch', passed: 'Eingepasst' };
  const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const since = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
  const maxGames = $derived(Math.max(1, ...(data?.byGame.map((g) => g.games) ?? [1])));
</script>

{#if error}
  <p class="error">{error}</p>
{:else if !data}
  <div class="loading" aria-busy="true"></div>
{:else}
  {@const s = data.summary}
  <section class="stats">
    <header>
      <Avatar name={data.user.username} id={data.user.id} size="4rem" />
      <div>
        <h1>{data.user.id === me.id ? 'Deine Statistik' : data.user.username}</h1>
        <p>Dabei seit {since.format(data.user.createdAt)}, an {s.tables} {s.tables === 1 ? 'Tisch' : 'Tischen'} gespielt.</p>
      </div>
    </header>

    <dl class="kpis">
      <div>
        <dt>Bilanz</dt>
        <dd class:neg={s.totalDelta < 0}>{s.totalDelta}</dd>
        <span>Punkte laut Liste</span>
      </div>
      <div>
        <dt>Spiele</dt>
        <dd>{s.handsPlayed}</dd>
        <span>davon {s.declarerGames} als Alleinspieler</span>
      </div>
      <div>
        <dt>Als Alleinspieler gewonnen</dt>
        <dd>{pct(s.declarerWins, s.declarerGames)}</dd>
        <span>{s.declarerWins} von {s.declarerGames}</span>
      </div>
      <div>
        <dt>Als Gegenspieler gewonnen</dt>
        <dd>{pct(s.defenderWins, s.defenderGames)}</dd>
        <span>{s.defenderWins} von {s.defenderGames}</span>
      </div>
    </dl>

    <div class="grid">
      <section class="block">
        <h2>Angesagte Spiele</h2>
        {#if data.byGame.length}
          <ul class="bars">
            {#each data.byGame as g (g.game)}
              <li>
                <span class="name">
                  {#if ['C', 'S', 'H', 'D'].includes(g.game)}
                    <SuitIcon suit={g.game as Suit} deck={settings.deckId} size="1rem" cut="var(--c-surface)" />
                  {/if}
                  {label(g.game)}
                </span>
                <span class="bar" style="--w:{(g.games / maxGames) * 100}%; --win:{g.games ? (g.wins / g.games) * 100 : 0}%">
                  <span class="fill"></span>
                </span>
                <span class="num">{g.wins}/{g.games}</span>
              </li>
            {/each}
          </ul>
          <p class="legend"><span class="sw won"></span> gewonnen <span class="sw lost"></span> verloren</p>
        {:else}
          <p class="muted">Noch kein Spiel als Alleinspieler.</p>
        {/if}
      </section>

      <section class="block">
        <h2>Weitere Werte</h2>
        <dl class="facts">
          <div><dt>Ø Augen als Alleinspieler</dt><dd>{s.avgDeclarerPoints ?? '–'}</dd></div>
          <div><dt>Kontra gegeben</dt><dd>{s.kontraGiven}</dd></div>
          <div><dt>Ramsch gespielt</dt><dd>{s.ramschHands}</dd></div>
          <div><dt>Ramsch verloren</dt><dd>{s.ramschLosses}</dd></div>
          <div><dt>Teuerstes Spiel</dt><dd class:neg={s.worstHand < 0}>{s.worstHand}</dd></div>
        </dl>
      </section>
    </div>

    <section class="block">
      <h2>Letzte Spiele</h2>
      {#if data.recent.length}
        <div class="scroll-x">
        <table class="recent">
          <thead>
            <tr><th>Tisch</th><th>Spiel</th><th>Rolle</th><th class="r">Wert</th><th class="r">Liste</th><th class="r">Zeit</th></tr>
          </thead>
          <tbody>
            {#each data.recent as r (r.tableId + '-' + r.handNo)}
              <tr>
                <td><a href="#/table/{r.tableId}">{r.tableName}</a> <span class="muted">#{r.handNo}</span></td>
                <td>
                  {r.kind === 'passed' ? 'Eingepasst' : label(r.game)}
                  {#if r.kind === 'game'}<span class="res" class:won={r.won === 1}>{r.won ? 'gewonnen' : 'verloren'}</span>{/if}
                </td>
                <td class="muted">{ROLE[r.role] ?? r.role}</td>
                <td class="r">{r.value ?? '–'}</td>
                <td class="r" class:neg={r.delta < 0}>{r.delta || ''}</td>
                <td class="r muted">{dateFmt.format(r.endedAt)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        </div>
      {:else}
        <p class="muted">Noch keine Spiele. Setz dich an einen <a href="#/">Tisch</a>.</p>
      {/if}
    </section>
  </section>
{/if}

<style>
  .stats {
    display: grid;
    gap: var(--sp-8);
    min-width: 0;
  }
  .scroll-x {
    overflow-x: auto;
  }
  .block {
    min-width: 0;
  }
  header {
    display: flex;
    align-items: center;
    gap: var(--sp-5);
  }
  header div {
    display: grid;
    gap: var(--sp-1);
  }
  h1 {
    font-size: var(--fs-3xl);
    letter-spacing: var(--tracking-display);
  }
  header p,
  .muted {
    color: var(--c-text-3);
  }
  .kpis {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1px;
    border-radius: var(--r-lg);
    overflow: hidden;
    background: var(--c-border);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  .kpis div {
    display: grid;
    gap: var(--sp-1);
    padding: var(--sp-5);
    background: var(--c-surface);
  }
  .kpis dt {
    font-size: var(--fs-sm);
    color: var(--c-text-2);
    font-weight: var(--fw-medium);
  }
  .kpis dd {
    font-size: var(--fs-2xl);
    font-weight: var(--fw-bold);
    letter-spacing: var(--tracking-tight);
  }
  .kpis span {
    font-size: var(--fs-xs);
    color: var(--c-text-3);
  }
  .grid {
    display: grid;
    align-items: start;
    grid-template-columns: 1.4fr 1fr;
    gap: var(--sp-4);
  }
  .block {
    display: grid;
    align-content: start;
    gap: var(--sp-4);
    padding: var(--sp-5) var(--sp-6);
    border-radius: var(--r-lg);
    background: var(--c-surface);
    box-shadow: inset 0 0 0 1px var(--c-border);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .bars {
    display: grid;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bars li {
    display: grid;
    grid-template-columns: 7rem 1fr 3rem;
    align-items: center;
    gap: var(--sp-3);
  }
  .name {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-semibold);
    font-size: var(--fs-md);
  }
  .bar {
    height: 0.6rem;
    border-radius: var(--r-pill);
    background: var(--c-bg-raised);
    overflow: hidden;
  }
  .fill {
    display: block;
    width: var(--w);
    height: 100%;
    border-radius: var(--r-pill);
    background: linear-gradient(90deg, var(--c-gold) var(--win), var(--c-danger) var(--win));
    animation: grow var(--dur-4) var(--ease-out);
  }
  @keyframes grow {
    from {
      width: 0;
    }
  }
  .num {
    text-align: right;
    color: var(--c-text-2);
    font-size: var(--fs-sm);
  }
  .legend {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-xs);
    color: var(--c-text-3);
  }
  .sw {
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 2px;
  }
  .sw.won {
    background: var(--c-gold);
  }
  .sw.lost {
    background: var(--c-danger);
    margin-left: var(--sp-2);
  }
  .facts {
    display: grid;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    padding: var(--sp-3) 0;
    border-bottom: 1px solid var(--c-border);
  }
  .facts div:last-child {
    border-bottom: 0;
  }
  .facts dt {
    color: var(--c-text-2);
  }
  .facts dd {
    font-weight: var(--fw-bold);
  }
  .recent {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-md);
  }
  .recent th {
    text-align: left;
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--c-text-3);
    padding: 0 var(--sp-2) var(--sp-2);
  }
  .recent td {
    padding: var(--sp-3) var(--sp-2);
    border-top: 1px solid var(--c-border);
  }
  .recent a {
    text-decoration: none;
    font-weight: var(--fw-semibold);
  }
  .recent a:hover {
    text-decoration: underline;
  }
  .r {
    text-align: right;
  }
  .recent th.r {
    text-align: right;
  }
  .res {
    margin-left: var(--sp-2);
    font-size: var(--fs-xs);
    color: var(--c-danger);
  }
  .res.won {
    color: var(--c-success);
  }
  .loading {
    height: 20rem;
    border-radius: var(--r-lg);
    background: var(--c-surface);
  }
  .error {
    color: var(--c-danger);
  }
  @media (max-width: 560px) {
    h1 {
      font-size: var(--fs-2xl);
    }
    header {
      align-items: flex-start;
    }
    .block {
      padding: var(--sp-4);
    }
    .bars li {
      grid-template-columns: 5.5rem 1fr 2.5rem;
    }
  }
  @media (max-width: 860px) {
    .kpis {
      grid-template-columns: 1fr 1fr;
    }
    .grid {
      grid-template-columns: 1fr;
    }
    .recent th:nth-child(3),
    .recent td:nth-child(3),
    .recent th:nth-child(6),
    .recent td:nth-child(6) {
      display: none;
    }
  }
</style>
