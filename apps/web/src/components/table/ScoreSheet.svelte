<script lang="ts">
  import { describeResult } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import Avatar from '../Avatar.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();
  const t = $derived(m.t);

  const nameOf = (id: number) => m.nameOf(id);
  const columns = $derived.by(() => {
    const ids = t.members.map((x) => x.userId);
    for (const row of t.scores)
      for (const id of [...row.players, ...Object.keys(row.deltas).map(Number)]) if (!ids.includes(id)) ids.push(id);
    return ids;
  });
  const rows = $derived([...t.scores].reverse());
  const describe = (row: (typeof t.scores)[number]) =>
    row.result ? describeResult(row.result, (s) => nameOf(row.players[s]!), settings.deck) : row.summary;
</script>

<div class="sheet">
  <table>
    <thead>
      <tr>
        <th scope="col" class="no"><span class="sr-only">Spiel</span></th>
        {#each columns as id (id)}
          <th scope="col" class:me={id === m.me.id}>
            <span class="who" title={nameOf(id)}>
              <Avatar name={nameOf(id)} {id} size="1.5rem" />
              <span class="n">{id === m.me.id ? 'Du' : nameOf(id)}</span>
            </span>
          </th>
        {/each}
      </tr>
      <tr class="totals">
        <th scope="row" class="no">Summe</th>
        {#each columns as id (id)}
          {@const v = t.totals[id] ?? 0}
          <td class:neg={v < 0} class:me={id === m.me.id}>
            {#key v}<span class="num">{v}</span>{/key}
          </td>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.handNo)}
        <tr class="hand">
          <th scope="row" class="no">
            {row.handNo}{#if row.bock}<span class="bock" title="Bockspiel">B</span>{/if}
          </th>
          {#each columns as id (id)}
            {@const d = row.deltas[id]}
            <td class:neg={(d ?? 0) < 0} class:out={!row.players.includes(id)}>
              {d ?? (row.players.includes(id) ? '' : '–')}
            </td>
          {/each}
        </tr>
        <tr class="desc"><td colspan={columns.length + 1}>{describe(row)}</td></tr>
      {:else}
        <tr class="desc empty"><td colspan={columns.length + 1}>Nach dem ersten Spiel stehen hier die Verluste jeder Runde.</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .sheet {
    overflow: auto;
    min-height: 0;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  thead {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--c-surface);
  }
  th,
  td {
    padding: 6px 8px;
    text-align: right;
  }
  th {
    font-weight: var(--fw-semibold);
  }
  .who {
    display: inline-grid;
    justify-items: end;
    gap: 4px;
  }
  .n {
    max-width: 4.5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--c-text-3);
    font-size: var(--fs-xs);
  }
  th.me .n {
    color: var(--c-gold);
  }
  .no {
    width: 3.2rem;
    text-align: left;
    color: var(--c-text-3);
    font-weight: var(--fw-medium);
    white-space: nowrap;
  }
  .totals th,
  .totals td {
    padding-block: 9px;
    border-top: 1px solid var(--c-border);
    border-bottom: 1px solid var(--c-border);
    font-size: var(--fs-md);
    font-weight: var(--fw-bold);
  }
  .totals .no {
    color: var(--c-text);
  }
  .totals td.me {
    background: var(--c-gold-soft);
  }
  .num {
    display: inline-block;
    animation: bump var(--dur-4) var(--ease-out);
  }
  @keyframes bump {
    from {
      color: var(--c-gold-strong);
      transform: translateY(-3px);
    }
  }
  .hand td {
    padding-bottom: 0;
    font-weight: var(--fw-semibold);
  }
  .hand .no {
    padding-bottom: 0;
  }
  td.out {
    color: var(--c-text-3);
    opacity: 0.5;
    font-weight: var(--fw-regular);
  }
  .desc td {
    padding-top: 1px;
    padding-bottom: 9px;
    text-align: left;
    color: var(--c-text-3);
    font-size: var(--fs-xs);
    border-bottom: 1px solid var(--c-border);
  }
  .empty td {
    padding: var(--sp-4) 8px;
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
  }
  .bock {
    display: inline-block;
    margin-left: 5px;
    padding: 0 4px;
    border-radius: var(--r-xs);
    background: var(--c-gold-soft);
    color: var(--c-gold);
    font-size: 10px;
    font-weight: var(--fw-bold);
    vertical-align: 1px;
  }
</style>
