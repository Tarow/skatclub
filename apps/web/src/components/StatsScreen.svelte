<script lang="ts">
  import type { Suit } from '@skat/engine';
  import { onMount } from 'svelte';
  import { api, type Me } from '../lib/api';
  import { gameName } from '../lib/deck';
  import { userTone } from '../lib/seats';
  import { settings } from '../lib/settings.svelte';
  import Disc from './Disc.svelte';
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

  const isSuit = (g: string | null): g is Suit => !!g && ['C', 'S', 'H', 'D'].includes(g);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–');
  const label = (game: string | null) => {
    if (!game) return '–';
    if (isSuit(game)) return gameName({ kind: 'suit', trump: game }, settings.deck);
    return gameName({ kind: game as 'grand' }, settings.deck);
  };
  const ROLE: Record<string, string> = {
    declarer: 'Alleinspieler',
    defender: 'Gegenspieler',
    ramsch: 'Ramsch',
    passed: 'Eingepasst',
  };
  const dateFmt = new Intl.DateTimeFormat('de-DE', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
  const since = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' });
  const own = $derived(data ? data.user.id === me.id : false);
  const last10 = $derived(data?.recent.filter((r) => r.role === 'declarer' && r.kind === 'game').slice(0, 10) ?? []);
</script>

{#snippet suit(game: string)}
  {#if isSuit(game)}<span class="glyph">
      <SuitIcon suit={game} deck={settings.deckId} size="1em" cut="var(--c-white)" />
    </span>{/if}
{/snippet}

{#if error}
  <p class="field-error">{error}</p>
{:else if !data}
  <div class="loading" aria-busy="true"></div>
{:else}
  {@const s = data.summary}
  <section class="stats">
    <header>
      <div>
        <h1 class="display">{own ? 'Statistik' : data.user.username}</h1>
        <p>Dabei seit {since.format(data.user.createdAt)} · an {s.tables} {s.tables === 1 ? 'Tisch' : 'Tischen'}</p>
      </div>
      <Disc name={data.user.username} tone={userTone(me.id, data.user.id)} size={44} />
    </header>

    <div class="cols">
      <div class="col">
        <dl class="kpis on-cobalt">
          <div>
            <dd class="big">{s.handsPlayed}</dd>
            <dt>Spiele mitgespielt</dt>
          </div>
          <div>
            <dd class="big" class:mine={own}>{pct(s.declarerWins, s.declarerGames)}</dd>
            <dt>als Alleinspieler gewonnen</dt>
          </div>
          <div>
            <dd>{s.declarerGames}</dd>
            <dt>selbst gespielt</dt>
          </div>
          <div>
            <dd>{s.avgDeclarerPoints ?? '–'}</dd>
            <dt>Ø Augen als Alleinspieler</dt>
          </div>
        </dl>

        <section class="panel card">
          <div class="head">
            <h2>Lieblingsspiele</h2>
            <span>Anteil · gewonnen</span>
          </div>
          {#if data.byGame.length}
            <ul class="bars">
              {#each data.byGame as g (g.game)}
                <li>
                  <span class="name">{@render suit(g.game)}{label(g.game)}</span>
                  <span class="track">
                    <span class="fill" style="width:{s.declarerGames ? (g.games / s.declarerGames) * 100 : 0}%"></span>
                  </span>
                  <span class="num">{pct(g.wins, g.games)}</span>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="muted">Noch kein Spiel als Alleinspieler.</p>
          {/if}
        </section>

        <section class="panel card">
          <div class="head">
            <h2>Letzte 10 eigene Spiele</h2>
            <span>● gewonnen ✕ verloren</span>
          </div>
          {#if last10.length}
            <ol class="streak">
              {#each last10 as r (r.tableId + '-' + r.handNo)}
                <li class:lost={!r.won} title="{label(r.game)} {r.won ? 'gewonnen' : 'verloren'}">
                  {#if !r.won}✕{/if}<span class="sr-only">{label(r.game)} {r.won ? 'gewonnen' : 'verloren'}</span>
                </li>
              {/each}
            </ol>
          {:else}
            <p class="muted">Noch keine eigenen Spiele.</p>
          {/if}
        </section>
      </div>

      <div class="col">
        <section class="panel card">
          <h2>Weitere Werte</h2>
          <dl class="facts">
            <div>
              <dt>Bilanz laut Liste</dt>
              <dd>{s.totalDelta}</dd>
            </div>
            <div>
              <dt>Als Gegenspieler gewonnen</dt>
              <dd>{pct(s.defenderWins, s.defenderGames)}</dd>
            </div>
            <div>
              <dt>Kontra gegeben</dt>
              <dd>{s.kontraGiven}</dd>
            </div>
            <div>
              <dt>Ramsch gespielt · verloren</dt>
              <dd>{s.ramschHands} · {s.ramschLosses}</dd>
            </div>
            <div>
              <dt>Teuerstes Spiel</dt>
              <dd>{s.worstHand}</dd>
            </div>
          </dl>
        </section>

        <section class="panel card">
          <h2>Letzte Spiele</h2>
          {#if data.recent.length}
            <ul class="recent">
              {#each data.recent as r (r.tableId + '-' + r.handNo)}
                <li>
                  <span class="what">
                    <strong>{@render suit(r.game ?? '')}{r.kind === 'passed' ? 'Eingepasst' : label(r.game)}</strong>
                    <span>
                      <a href="#/table/{r.tableId}">{r.tableName}</a> · Spiel {r.handNo} · {ROLE[r.role] ?? r.role}
                    </span>
                  </span>
                  <span class="res">
                    <strong>{r.delta || (r.value ?? '–')}</strong>
                    <span class:lost={r.kind === 'game' && !r.won}>
                      {r.kind === 'game' ? (r.won ? 'gewonnen' : 'verloren') : dateFmt.format(r.endedAt)}
                    </span>
                  </span>
                </li>
              {/each}
            </ul>
          {:else}
            <p class="muted">Noch keine Spiele. Setz dich an einen <a href="#/">Tisch</a>.</p>
          {/if}
        </section>
      </div>
    </div>
  </section>
{/if}

<style>
  .stats {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-4);
    padding: var(--sp-4) 2px var(--sp-2);
  }
  h1 {
    font-size: 2.5rem;
  }
  header > :global(.disc) {
    display: none;
  }
  header p {
    margin-top: 6px;
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 12px;
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .kpis {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 14px;
    padding: 18px;
    border-radius: 28px;
    background: var(--c-cobalt);
    color: var(--c-on-cobalt);
  }
  .kpis div {
    display: flex;
    flex-direction: column;
  }
  .kpis dd {
    font-size: var(--fs-2xl);
    font-weight: 900;
    line-height: 1;
  }
  .kpis dd.big {
    font-size: var(--fs-4xl);
    font-stretch: var(--wdth-bid);
  }
  .kpis dd.mine {
    color: var(--c-you);
  }
  .kpis dt {
    order: 2;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--c-on-cobalt-2);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 16px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: var(--sp-2);
  }
  h2 {
    font-size: 1rem;
  }
  .head span {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--c-muted);
  }
  .bars {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .bars li {
    display: grid;
    grid-template-columns: 6rem 1fr 3rem;
    gap: 8px;
    align-items: center;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .name,
  .what strong {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .glyph {
    display: inline-block;
    width: 1em;
    height: 1em;
  }
  .track {
    height: 14px;
    border-radius: 7px;
    background: var(--c-chip);
  }
  .fill {
    display: block;
    height: 100%;
    border-radius: 7px;
    background: var(--c-ink);
  }
  .num {
    text-align: right;
  }
  .streak {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .streak li {
    display: grid;
    place-items: center;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--c-ink);
    font-size: var(--fs-xs);
    font-weight: 900;
  }
  .streak li.lost {
    background: var(--c-tomato);
    border: 2px solid var(--c-ink);
  }
  .facts {
    display: grid;
  }
  .facts div {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: 10px 0;
    font-size: var(--fs-md);
    font-weight: 600;
  }
  .facts div + div {
    border-top: 1.5px solid var(--c-line);
  }
  .facts dd {
    font-weight: 800;
  }
  .recent {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .recent li {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: 10px 0;
  }
  .recent li + li {
    border-top: 1.5px solid var(--c-line);
  }
  .what,
  .res {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .what strong {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .what span,
  .res span {
    font-size: var(--fs-xs);
    color: var(--c-text-2);
  }
  .res {
    align-items: flex-end;
  }
  .res strong {
    font-size: var(--fs-lg);
    font-weight: 900;
  }
  .res span.lost {
    color: var(--c-error);
    font-weight: 700;
  }
  .muted {
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }
  .loading {
    height: 20rem;
    border-radius: 28px;
    background: var(--c-line);
  }
  @media (max-width: 860px) {
    header {
      padding-top: 0;
    }
    header > :global(.disc) {
      display: grid;
    }
    .cols {
      grid-template-columns: 1fr;
    }
  }
</style>
