<script lang="ts">
  import { TERM } from '../../lib/skatTerms';
  import type { TableSettings } from '@skat/engine';
  import { scoringName } from '../../lib/scoring';
  import { m } from '../../paraglide/messages.js';

  /** card: a panel with the REGELN eyebrow; titled: a panel with a bold title and note (Auswertung);
      sheet: bare rows for the phone's rules sheet, which has its own title */
  let { settings, variant = 'card' }: { settings: TableSettings; variant?: 'card' | 'titled' | 'sheet' } = $props();

  const uid = $props.id();
  const onOff = (b: boolean) => ({ value: b ? m.rule_on() : m.rule_off(), off: !b });
  type Row = { label: string; value: string; off?: boolean; sub?: boolean; total?: boolean };
  const rows: Row[] = $derived([
    { label: TERM.ramsch, ...onOff(settings.ramsch) },
    // tables from before these options played with both
    ...(settings.ramsch
      ? [
          { label: 'Jungfrau', ...onOff(settings.jungfrau !== false), sub: true },
          { label: TERM.durchmarsch, ...onOff(settings.durchmarsch !== false), sub: true },
        ]
      : []),
    { label: m.rule_bock_rounds(), ...onOff(settings.bock) },
    ...(settings.bock
      ? [
          { label: '60 : 60', ...onOff(settings.bockTriggers.sixtySixty), sub: true },
          { label: m.new_trigger_kontra_lost(), ...onOff(settings.bockTriggers.kontraLost), sub: true },
          { label: m.new_trigger_value100(), ...onOff(settings.bockTriggers.value100), sub: true },
        ]
      : []),
    { label: `${TERM.kontra} & ${TERM.re}`, ...onOff(settings.kontra) },
    { label: m.new_scoring(), value: scoringName(settings.scoringMode), total: true },
  ]);
</script>

<section
  class="rules {variant}"
  class:panel={variant !== 'sheet'}
  aria-labelledby={variant !== 'sheet' ? uid : undefined}>
  {#if variant === 'card'}<h2 id={uid} class="kicker">{m.wr_rules()}</h2>{/if}
  {#if variant === 'titled'}
    <div class="head">
      <h2 id={uid}>{m.wr_rules()}</h2>
      <span>{m.ev_rules_note()}</span>
    </div>
  {/if}
  <ul>
    {#each rows as r (r.label)}
      <li class:sub={r.sub} class:total={r.total}>
        <span>{r.label}</span> <strong class:off={r.off}>{r.value}</strong>
      </li>
    {/each}
  </ul>
</section>

<style>
  @import '../../styles/breakpoints.css';

  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 18px 8px;
  }
  .titled {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    padding: 16px 18px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    height: 22px;
  }
  .head h2 {
    font-size: 1rem;
    font-weight: 900;
    white-space: nowrap;
  }
  .head span {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--muted);
    white-space: nowrap;
  }
  .sheet {
    padding: 4px 18px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: var(--r-card);
    background: var(--surface);
  }
  .kicker {
    font-size: var(--fs-xs);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding: 8px 0;
    font-size: 0.875rem;
    font-weight: 700;
  }
  .sheet li {
    min-height: 44px;
    padding: 4px 0;
    font-size: 0.9375rem;
  }
  li + li {
    border-top: var(--bw-hair) solid var(--divider);
  }
  li + li.total {
    border-top: var(--bw) solid var(--line);
  }
  li.sub span {
    padding-left: 18px;
    font-weight: 600;
  }
  strong {
    flex-shrink: 0;
    font-weight: 700;
    text-align: right;
  }
  strong.off {
    color: var(--muted);
  }
  .titled ul {
    flex: 1;
    display: flex;
    flex-direction: column;
  }
  .titled li {
    height: 30px;
    padding: 0;
  }
  .titled li span {
    white-space: nowrap;
  }
  .titled strong {
    font-weight: 800;
  }
  .titled strong.off {
    font-weight: 600;
  }
  .titled li.total {
    height: 34px;
    margin-top: auto;
  }
  .titled li.total strong {
    font-weight: 900;
  }
  .titled li.sub span {
    padding-left: 16px;
  }
  @media (--phone) {
    .titled {
      gap: 6px;
      padding: 14px 16px;
    }
    .titled li {
      height: 34px;
    }
    .titled li.total {
      height: 36px;
    }
  }
</style>
