<script lang="ts">
  import type { TableView } from '@skat/engine';

  let { table }: { table: TableView } = $props();

  const nameOf = (id: number) => table.members.find((m) => m.userId === id)?.name ?? '–';
  // members first, then anyone who left but still has entries on the sheet
  const columns = $derived.by(() => {
    const ids = table.members.map((m) => m.userId);
    for (const row of table.scores) for (const id of [...row.players, ...Object.keys(row.deltas).map(Number)])
      if (!ids.includes(id)) ids.push(id);
    return ids;
  });
  const rows = $derived([...table.scores].reverse());
</script>

<div class="block">
  <h2>Skatblock</h2>
  <div class="scroll">
    <table>
      <thead>
        <tr>
          <th class="no" scope="col">Nr.</th>
          {#each columns as id (id)}
            <th scope="col">{nameOf(id)}</th>
          {/each}
        </tr>
      </thead>
      <tbody>
        <tr class="totals">
          <th scope="row">Summe</th>
          {#each columns as id (id)}
            <td data-total={id}>{table.totals[id] ?? 0}</td>
          {/each}
        </tr>
        {#each rows as row (row.handNo)}
          <tr title={row.summary}>
            <th scope="row" class="no">
              {row.handNo}{#if row.bock}<span class="bock" title="Bockspiel">B</span>{/if}
            </th>
            {#each columns as id (id)}
              <td class:out={!row.players.includes(id)}>{row.deltas[id] ?? (row.players.includes(id) ? '' : '·')}</td>
            {/each}
          </tr>
          <tr class="desc">
            <td colspan={columns.length + 1}>{row.summary}</td>
          </tr>
        {:else}
          <tr class="desc"><td colspan={columns.length + 1}>Noch keine Spiele.</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .block {
    background-color: var(--paper);
    background-image:
      linear-gradient(var(--grid) 1px, transparent 1px),
      linear-gradient(90deg, var(--grid) 1px, transparent 1px);
    background-size: 1.25rem 1.25rem;
    border-radius: 4px 4px 12px 12px;
    padding: 0.9rem 0.9rem 1.2rem;
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.3);
    border-top: 0.9rem solid #c9cfd6;
  }
  h2 {
    font-size: 1rem;
    margin-bottom: 0.5rem;
  }
  .scroll {
    max-height: 26rem;
    overflow: auto;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font-family: var(--hand);
    color: var(--ink);
    font-size: 1.35rem;
  }
  th {
    font-family: var(--ui);
    font-size: 0.8rem;
    color: var(--text);
    font-weight: 600;
    text-align: right;
    padding: 0.2rem 0.4rem;
    border-bottom: 2px solid var(--ink-red);
  }
  tbody th {
    border: 0;
  }
  .no {
    text-align: left;
    width: 2.5rem;
  }
  td {
    text-align: right;
    padding: 0 0.4rem;
    line-height: 1.3;
  }
  td.out {
    color: #9aa6b4;
  }
  .totals td {
    font-weight: 700;
    border-bottom: 1.5px solid var(--ink);
  }
  .desc td {
    text-align: left;
    font-family: var(--ui);
    font-size: 0.75rem;
    color: var(--muted);
    padding-bottom: 0.3rem;
  }
  .bock {
    display: inline-grid;
    place-items: center;
    width: 1.1rem;
    height: 1.1rem;
    margin-left: 0.25rem;
    border: 1.5px solid var(--ink-red);
    border-radius: 50%;
    color: var(--ink-red);
    font-family: var(--hand);
    font-size: 0.85rem;
  }
</style>
