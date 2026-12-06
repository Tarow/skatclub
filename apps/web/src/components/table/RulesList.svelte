<script lang="ts">
  import type { TableSettings } from '@skat/engine';
  import { scoringName } from '../../lib/scoring';
  import { m as msg } from '../../paraglide/messages.js';

  /** card: a panel with the REGELN eyebrow; sheet: bare rows for the phone's rules sheet, which has its own title */
  let { settings, variant = 'card' }: { settings: TableSettings; variant?: 'card' | 'sheet' } = $props();

  const uid = $props.id();
  const onOff = (b: boolean) => (b ? msg.rule_on() : msg.rule_off());
  const rows = $derived([
    { label: 'Ramsch', value: onOff(settings.ramsch) },
    // tables from before these options played with both
    ...(settings.ramsch
      ? [
          { label: 'Jungfrau', value: onOff(settings.jungfrau !== false), sub: true },
          { label: 'Durchmarsch', value: onOff(settings.durchmarsch !== false), sub: true },
        ]
      : []),
    { label: msg.rule_bock_rounds(), value: onOff(settings.bock) },
    ...(settings.bock
      ? [
          { label: '60 : 60', value: onOff(settings.bockTriggers.sixtySixty), sub: true },
          { label: msg.new_trigger_kontra_lost(), value: onOff(settings.bockTriggers.kontraLost), sub: true },
          { label: msg.new_trigger_value100(), value: onOff(settings.bockTriggers.value100), sub: true },
        ]
      : []),
    { label: 'Kontra & Re', value: onOff(settings.kontra) },
    { label: msg.new_scoring(), value: scoringName(settings.scoringMode) },
  ]);
</script>

<section
  class="rules {variant}"
  class:panel={variant === 'card'}
  aria-labelledby={variant === 'card' ? uid : undefined}>
  {#if variant === 'card'}<h2 id={uid} class="kicker">{msg.wr_rules()}</h2>{/if}
  <ul>
    {#each rows as r (r.label)}
      <li class:sub={r.sub}><span>{r.label}</span> <strong>{r.value}</strong></li>
    {/each}
  </ul>
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 18px 8px;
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
    min-height: 48px;
    padding: 4px 0;
    font-size: 0.9375rem;
  }
  li + li {
    border-top: var(--bw-hair) solid var(--divider);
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
  @media (max-width: 760px) {
    li {
      min-height: 48px;
    }
  }
</style>
