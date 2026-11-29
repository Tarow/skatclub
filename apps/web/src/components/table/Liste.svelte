<script lang="ts">
  import { SCORING_MODES, type ScoreRow } from '@skat/engine';
  import { TONE_VAR, initial } from '../../lib/seats';
  import { socket } from '../../lib/socket.svelte';
  import Button from '../Button.svelte';
  import Disc from '../Disc.svelte';
  import GameReport from './GameReport.svelte';
  import { contractName, matadorText, type TableModel } from './model';

  let { m, handNo, oninvite, copied }: { m: TableModel; handNo: number | null; oninvite: () => void; copied: boolean } =
    $props();

  const t = $derived(m.t);
  type Filter = 'all' | 'lost' | 'bock' | 'mine';
  let filter = $state<Filter>('all');
  const FILTERS: { id: Filter; label: string }[] = [
    { id: 'all', label: 'Alle' },
    { id: 'lost', label: 'Verloren' },
    { id: 'bock', label: 'Bock' },
    { id: 'mine', label: 'Meine Spiele' },
  ];

  // every member who ever appears on the sheet gets a column
  const columns = $derived.by(() => {
    const ids = t.members.map((x) => x.userId);
    for (const row of t.scores)
      for (const id of [...row.players, ...Object.keys(row.deltas).map(Number)]) if (!ids.includes(id)) ids.push(id);
    return ids;
  });
  const declarerOf = (row: ScoreRow) => (row.result.kind === 'game' ? row.players[row.result.declarer]! : null);
  const lost = (row: ScoreRow) => row.result.kind === 'ramsch' || (row.result.kind === 'game' && !row.result.won);
  const rows = $derived(
    [...t.scores].reverse().filter((row) => {
      if (filter === 'lost') return lost(row);
      if (filter === 'bock') return row.bock;
      if (filter === 'mine') return declarerOf(row) === m.me.id;
      return true;
    }),
  );
  const allNos = $derived(t.scores.map((r) => r.handNo));
  const current = $derived(handNo !== null ? (t.scores.find((r) => r.handNo === handNo) ?? null) : null);
  // desktop shows a report next to the table; default to the latest game
  const shown = $derived(current ?? t.scores.at(-1) ?? null);
  const neighbours = (n: number) => {
    const i = allNos.indexOf(n);
    return { prev: allNos[i - 1] ?? null, next: allNos[i + 1] ?? null };
  };

  function describe(row: ScoreRow) {
    const r = row.result;
    const others = (ex: number | null) => row.players.filter((p) => p !== ex).map((p) => m.nameOf(p));
    if (r.kind === 'passed')
      return { who: null, title: 'Eingepasst', meta: 'alle haben gepasst', ann: '–', value: '–', res: '' };
    if (r.kind === 'ramsch') {
      const losers = r.losers.map((s) => m.nameOf(row.players[s]));
      return {
        who: null,
        title: 'Ramsch',
        meta: `${losers.join(' & ')} verliert mit ${r.points[r.losers[0]!]} Augen`,
        ann: r.durchmarsch !== null ? 'Durchmarsch' : '–',
        value: r.loss,
        res: 'verloren',
      };
    }
    const d = row.players[r.declarer]!;
    const ann = [r.kontra !== null && 'Kontra', r.re && 'Re', r.overbid && 'überreizt'].filter(Boolean).join(' · ');
    const mat = r.game.kind === 'null' ? '' : ` ${matadorText(r.matadors)}`;
    return {
      who: d,
      title: `${m.nameOf(d)} · ${contractName(r.game, r.announcements)}${mat}`,
      meta: `gegen ${others(d).join(' & ')}${ann ? ` · ${ann}` : ''}`,
      ann: ann || '–',
      value: r.finalValue,
      res: r.won ? 'gewonnen' : 'verloren',
    };
  }
  const losses = (id: number) =>
    t.scores.filter((row) => {
      const r = row.result;
      if (r.kind === 'game') return !r.won && row.players[r.declarer] === id;
      return r.kind === 'ramsch' && r.losers.some((s) => row.players[s] === id);
    }).length;
  function role(id: number, active: boolean, online: boolean) {
    const parts: string[] = [];
    if (m.running && t.dealer === id) parts.push('gibt');
    if (m.running && t.players.includes(id)) parts.push('spielt');
    if (!parts.length) parts.push(!active ? 'macht Pause' : m.running ? 'schaut zu' : 'bereit');
    else if (!active) parts.push('danach Pause');
    if (!online) parts.push('offline');
    return parts.join(', ');
  }
</script>

{#snippet ini(id: number | null, size: number)}
  {#if id === null}
    <span class="ini ramsch" style="--s:{size}px">R</span>
  {:else}
    <span class="ini" class:ink={m.toneOf(id) === 'ink'} style="--s:{size}px; background:{TONE_VAR[m.toneOf(id)]}">
      {initial(m.nameOf(id))}
    </span>
  {/if}
{/snippet}

<div class="liste" class:detail={current !== null}>
  <section class="main">
    <div class="nav">
      <a class="pill" href="#/table/{t.id}">‹ Tisch</a>
      <span>{m.gameNo ? `Spiel ${m.gameNo}` : 'noch kein Spiel'}</span>
    </div>
    <div class="title">
      <h1 class="display">Liste</h1>
      <p>{t.name} · {SCORING_MODES[t.settings.scoringMode]?.name ?? ''}</p>
    </div>

    <ul class="totals on-cobalt" aria-label="Stand">
      {#each columns as id (id)}
        <li>
          <Disc name={m.nameOf(id)} tone={m.toneOf(id)} size={34} />
          <strong>{t.totals[id] ?? 0}</strong>
          <span>
            {id === m.me.id ? `${m.nameOf(id)} (du)` : m.nameOf(id)}<span class="lost-n">
              {` · ${losses(id)} verloren`}
            </span>
          </span>
        </li>
      {/each}
    </ul>

    <div class="filters" role="radiogroup" aria-label="Filter">
      {#each FILTERS as f (f.id)}
        <button role="radio" aria-checked={filter === f.id} class:on={filter === f.id} onclick={() => (filter = f.id)}>
          {f.label}
        </button>
      {/each}
    </div>

    <!-- phone: cards -->
    <ol class="rows">
      {#each rows as row (row.handNo)}
        {@const d = describe(row)}
        <li>
          <a href="#/table/{t.id}/liste/{row.handNo}" class:sel={shown?.handNo === row.handNo} class="row">
            <span class="n">{row.handNo}</span>
            {@render ini(d.who, 40)}
            <span class="txt"><strong>{d.title}</strong><small>{d.meta}{row.bock ? ' · Bock' : ''}</small></span>
            <span class="val"><strong>{d.value}</strong><small class:lost={d.res === 'verloren'}>{d.res}</small></span>
          </a>
        </li>
      {:else}
        <li class="empty">
          {t.scores.length
            ? 'Kein Spiel passt zu diesem Filter.'
            : 'Nach dem ersten Spiel stehen hier alle Spiele der Runde.'}
        </li>
      {/each}
    </ol>

    <!-- desktop: score sheet -->
    <div class="panel sheet">
      <table>
        <thead>
          <tr>
            <th>Nr</th><th>Spiel</th><th>Ansagen</th><th class="r">Wert</th><th>Ergebnis</th>
            {#each columns as id (id)}<th class="c">{m.nameOf(id)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.handNo)}
            {@const d = describe(row)}
            <tr
              class:sel={shown?.handNo === row.handNo}
              onclick={() => (location.hash = `#/table/${t.id}/liste/${row.handNo}`)}>
              <td class="n">{row.handNo}</td>
              <td>
                <a class="game" href="#/table/{t.id}/liste/{row.handNo}">
                  {@render ini(d.who, 30)}
                  <span>
                    <strong>{d.title}</strong><small>{m.nameOf(row.dealer)} gibt{row.bock ? ' · Bock' : ''}</small>
                  </span>
                </a>
              </td>
              <td class="ann">{d.ann}</td>
              <td class="r v">{d.value}</td>
              <td class="res" class:lost={d.res === 'verloren'}>{d.res}</td>
              {#each columns as id (id)}
                <td class="c" class:hit={row.deltas[id] !== undefined}>
                  {row.deltas[id] ?? (row.dealer === id && !row.players.includes(id) ? 'gibt' : '·')}
                </td>
              {/each}
            </tr>
          {/each}
        </tbody>
        <tfoot>
          <tr>
            <td></td><td colspan="4">Stand nach Spiel {t.scores.at(-1)?.handNo ?? 0}</td>
            {#each columns as id (id)}<td class="c">{t.totals[id] ?? 0}</td>{/each}
          </tr>
        </tfoot>
      </table>
    </div>

    <section class="panel people" aria-label="Am Tisch">
      <h2>Am Tisch</h2>
      <ul>
        {#each t.members as x (x.userId)}
          <li>
            <a href="#/stats/{x.userId}" class="p">
              <Disc name={x.name} tone={m.toneOf(x.userId)} size={36} offline={!x.online} />
              <span class="txt">
                <strong>{x.name}{x.userId === m.me.id ? ' (du)' : ''}</strong><small>
                  {role(x.userId, x.active, x.online)}
                </small>
              </span>
              {#if x.userId === t.hostId}<span class="chip">Gastgeber</span>{/if}
            </a>
          </li>
        {/each}
      </ul>
      <div class="actions">
        <Button size="sm" onclick={oninvite}>{copied ? 'Link kopiert' : 'Einladen'}</Button>
        {#if m.myMember}
          <Button size="sm" onclick={() => socket.send({ type: 'setActive', active: !m.myMember!.active })}>
            {m.myMember.active ? 'Pause machen' : 'Wieder mitspielen'}
          </Button>
        {/if}
        {#if m.isHost && m.running}
          <Button size="sm" onclick={() => socket.send({ type: 'abort' })}>Neu geben</Button>
        {/if}
        <Button size="sm" variant="dashed" onclick={() => socket.send({ type: 'leave' })}>Tisch verlassen</Button>
      </div>
    </section>
  </section>

  {#if shown}
    {@const nb = neighbours(shown.handNo)}
    <aside class="side panel">
      <GameReport {m} row={shown} prev={nb.prev} next={nb.next} />
    </aside>
  {/if}
</div>

<style>
  .liste {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 420px;
    gap: 24px;
    width: min(100%, 90rem);
    margin: 0 auto;
    padding: var(--sp-4) var(--sp-7) var(--sp-10);
  }
  .main {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }
  .nav {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .nav span {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--c-muted);
  }
  .pill {
    display: grid;
    place-items: center;
    height: var(--tap);
    padding: 0 22px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 22px;
    background: var(--c-white);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  h1 {
    font-size: 2.625rem;
  }
  .title p {
    margin-top: 4px;
    font-size: 0.875rem;
    color: var(--c-muted);
  }
  .totals {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 6px;
    margin: 0;
    padding: 14px 8px;
    border-radius: var(--r-card);
    background: var(--c-cobalt);
    color: var(--c-white);
    text-align: center;
    list-style: none;
    --disc-ink-edge: var(--c-white);
  }
  .totals li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .totals strong {
    font-size: 1.375rem;
    font-weight: 900;
    line-height: 1;
  }
  .totals span {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-label);
    font-weight: 600;
    color: var(--c-on-cobalt-2);
  }
  .filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .filters button {
    height: 36px;
    padding: 0 14px;
    border: 2px solid var(--c-ink);
    border-radius: 18px;
    background: transparent;
    font-size: var(--fs-sm);
    font-weight: 800;
    cursor: pointer;
  }
  .filters button.on {
    background: var(--c-ink);
    color: var(--c-white);
  }
  .ini {
    flex: none;
    display: grid;
    line-height: 1;
    place-items: center;
    width: var(--s);
    height: var(--s);
    border: 2px solid var(--c-ink);
    border-radius: 50%;
    font-size: calc(var(--s) * 0.43);
    font-weight: 900;
    color: var(--c-ink);
  }
  .ini.ink {
    color: var(--c-white);
  }
  .ini.ramsch {
    background: var(--c-chip);
  }
  .rows {
    display: none;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: grid;
    grid-template-columns: 24px 40px minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border: var(--bw) solid var(--c-ink);
    border-radius: var(--r-tile);
    background: var(--c-white);
    text-decoration: none;
  }
  .row .n {
    font-size: 0.875rem;
    font-weight: 800;
    color: var(--c-text-2);
  }
  .txt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .txt strong {
    font-size: var(--fs-md);
    font-weight: 800;
    line-height: 1.2;
  }
  .txt small {
    font-size: var(--fs-xs);
    line-height: 1.3;
    color: var(--c-text-2);
  }
  .val {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
  }
  .val strong {
    font-size: 1.1875rem;
    font-weight: 900;
    line-height: 1;
  }
  .val small {
    margin-top: 3px;
    font-size: var(--fs-label);
    font-weight: 700;
    color: var(--c-muted);
  }
  .val small.lost,
  .res.lost {
    color: var(--c-error);
  }
  .empty {
    padding: var(--sp-6) var(--sp-4);
    text-align: center;
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }

  .sheet {
    padding: 10px;
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0 4px;
  }
  th {
    padding: 6px 8px;
    text-align: left;
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--c-muted);
  }
  td {
    padding: 4px 8px;
    height: 54px;
    font-size: var(--fs-md);
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr td:first-child {
    border-radius: 14px 0 0 14px;
  }
  tbody tr td:last-child {
    border-radius: 0 14px 14px 0;
  }
  tbody tr.sel td {
    background: var(--c-you);
  }
  .r {
    text-align: right;
  }
  .c {
    width: 52px;
    text-align: center;
    color: var(--c-muted);
  }
  td.c.hit {
    font-weight: 800;
    color: var(--c-ink);
  }
  .n {
    font-weight: 800;
  }
  .game {
    display: flex;
    align-items: center;
    gap: 10px;
    text-decoration: none;
  }
  .game > span:not(.ini) {
    display: flex;
    flex-direction: column;
  }
  .game strong {
    font-weight: 800;
  }
  .game small {
    font-size: var(--fs-xs);
    color: var(--c-text-2);
  }
  .ann {
    font-size: var(--fs-xs);
    font-weight: 600;
  }
  .v {
    font-weight: 900;
  }
  .res {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--c-muted);
  }
  tfoot td {
    border-top: var(--bw) solid var(--c-ink);
    font-weight: 900;
    color: var(--c-ink);
  }
  tbody tr.sel .res.lost {
    color: var(--c-ink);
  }

  .people {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 8px;
    padding: 14px 16px;
  }
  .people h2 {
    font-size: var(--fs-lg);
  }
  .people ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .p {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 0;
    text-decoration: none;
  }
  .p .txt {
    flex: 1;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .side {
    align-self: start;
    position: sticky;
    top: var(--sp-4);
    max-height: calc(100dvh - 2rem);
    overflow: auto;
    padding: 18px 20px;
  }

  .lost-n {
    display: none;
  }
  /* desktop: one white tile per player instead of the cobalt bar */
  @media (min-width: 1024px) {
    .totals {
      grid-auto-flow: row;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: var(--sp-4);
      padding: 0;
      background: none;
      color: var(--c-ink);
      text-align: left;
      --disc-ink-edge: var(--c-ink);
    }
    .totals li {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas: 'disc num' 'disc name';
      align-items: center;
      column-gap: var(--sp-3);
      row-gap: 0;
      padding: 14px 16px;
      border: var(--bw) solid var(--c-ink);
      border-radius: var(--r-card);
      background: var(--c-white);
    }
    /* Disc sets its size inline, so the larger tile disc needs !important */
    .totals li > :global(.disc) {
      grid-area: disc;
      --size: 48px !important;
    }
    .totals strong {
      grid-area: num;
      font-size: var(--fs-2xl);
    }
    .totals span {
      grid-area: name;
      white-space: normal;
      font-size: var(--fs-xs);
      color: var(--c-text-2);
    }
    .totals .lost-n {
      display: inline;
    }
  }

  @media (max-width: 1023px) {
    .liste {
      grid-template-columns: minmax(0, 1fr);
      padding: calc(env(safe-area-inset-top) + 10px) 16px calc(env(safe-area-inset-bottom) + 16px);
    }
    .rows {
      display: flex;
    }
    .sheet {
      display: none;
    }
    /* phone: the report replaces the list instead of sitting beside it */
    .side {
      display: none;
    }
    .detail .main {
      display: none;
    }
    .detail .side {
      display: block;
      position: static;
      max-height: none;
      padding: 0;
      border: 0;
      background: none;
    }
  }
</style>
