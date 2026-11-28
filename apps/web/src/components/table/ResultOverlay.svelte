<script lang="ts">
  import { fly, fade } from 'svelte/transition';
  import { motion } from '../../lib/cardMotion';
  import { describeResult, gameName } from '../../lib/deck';
  import { settings } from '../../lib/settings.svelte';
  import { socket } from '../../lib/socket.svelte';
  import Button from '../Button.svelte';
  import PlayingCard from '../PlayingCard.svelte';
  import SuitIcon from '../SuitIcon.svelte';
  import type { TableModel } from './model';

  let { m }: { m: TableModel } = $props();

  const t = $derived(m.t);
  const h = $derived(m.h!);
  const r = $derived(t.lastResult!.result);
  const delta = $derived(t.scores.at(-1)?.deltas[m.me.id]);
  const seatName = (s: number) => m.nameOf(m.seatUser(s));
  const summary = $derived(describeResult(r, seatName, settings.deck));
  const headline = $derived.by(() => {
    if (r.kind === 'passed') return 'Eingepasst';
    if (r.kind === 'ramsch') return r.durchmarsch !== null ? 'Durchmarsch' : 'Ramsch';
    const who = r.declarer === m.you ? 'Du hast' : `${m.seatName(r.declarer)} hat`;
    return `${who} ${r.won ? 'gewonnen' : r.overbid ? 'sich überreizt' : 'verloren'}`;
  });
  const tone = $derived(r.kind === 'game' ? (r.won ? 'won' : 'lost') : 'neutral');
</script>

<div class="scrim" transition:fade={{ duration: motion(240) }}>
  <article class="slip" data-testid="result" in:fly={{ y: 16, duration: motion(360), delay: motion(120) }} aria-labelledby="result-title">
    <header class={tone}>
      {#if r.kind === 'game' && r.game.kind === 'suit'}
        <span class="suit"><SuitIcon suit={r.game.trump} deck={settings.deckId} size="1.4rem" /></span>
      {/if}
      <div>
        <h2 id="result-title">{headline}</h2>
        <p>{r.kind === 'passed' ? 'Alle haben gepasst. Es wird neu gegeben.' : summary}</p>
      </div>
    </header>

    {#if r.kind === 'game'}
      <dl class="figures">
        {#if r.game.kind !== 'null'}
          <div><dt>Augen</dt><dd>{r.declarerPoints}<small>&nbsp;zu {r.defenderPoints}</small></dd></div>
          <div><dt>{r.matadors > 0 ? 'Mit' : 'Ohne'}</dt><dd>{Math.abs(r.matadors)}</dd></div>
          <div><dt>Spielstufe</dt><dd>{r.multiplier}</dd></div>
        {:else}
          <div><dt>Spiel</dt><dd>{gameName(r.game, settings.deck)}</dd></div>
          <div><dt>Stiche</dt><dd>{r.declarerTricks}</dd></div>
        {/if}
        <div class="total"><dt>Wert</dt><dd>{r.finalValue}</dd></div>
      </dl>
      {#if r.kontra !== null || r.bock > 1 || r.overbid}
        <p class="mods">
          {[r.kontra !== null && 'Kontra', r.re && 'Re', r.bock > 1 && 'Bockspiel', r.overbid && `überreizt bei ${r.bid}`].filter(Boolean).join(', ')}
        </p>
      {/if}
    {:else if r.kind === 'ramsch'}
      <dl class="figures">
        {#each r.points as p, i (i)}
          <div class:loser={r.losers.includes(i as 0 | 1 | 2)}><dt>{m.seatName(i)}</dt><dd>{p}<small>&nbsp;Augen</small></dd></div>
        {/each}
      </dl>
    {/if}

    {#if h.reveal && r.kind !== 'passed'}
      <div class="skat">
        <div>
          <span>Skat</span>
          <div class="cards">{#each h.reveal.skat as c (c)}<PlayingCard card={c} size="sm" />{/each}</div>
        </div>
        {#if h.reveal.discarded}
          <div>
            <span>Gedrückt</span>
            <div class="cards">{#each h.reveal.discarded as c (c)}<PlayingCard card={c} size="sm" />{/each}</div>
          </div>
        {/if}
      </div>
    {/if}

    <footer>
      <div class="mine">
        {#if delta}
          <span>Für dich</span>
          <strong class="neg">{delta}</strong>
        {:else if t.players.includes(m.me.id)}
          <span>Keine Verluste für dich</span>
        {/if}
      </div>
      {#if m.myMember}
        <Button variant="primary" onclick={() => socket.send({ type: 'nextHand' })}>Nächstes Spiel</Button>
      {/if}
    </footer>
  </article>
</div>

<style>
  .scrim {
    position: absolute;
    inset: 0;
    z-index: var(--z-banner);
    display: grid;
    place-items: center;
    padding: var(--sp-4);
    background: radial-gradient(60% 60% at 50% 45%, rgb(9 26 20 / 0.35), rgb(9 26 20 / 0.6));
  }
  .slip {
    width: min(27rem, 100%);
    border-radius: var(--r-lg);
    background: var(--c-paper);
    color: var(--c-ink);
    box-shadow: var(--sh-3);
    overflow: hidden;
  }
  header {
    display: flex;
    gap: var(--sp-3);
    align-items: flex-start;
    padding: var(--sp-6) var(--sp-6) var(--sp-4);
  }
  .suit {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    flex: none;
    border-radius: 50%;
    background: #fff;
    box-shadow: inset 0 0 0 1px rgb(32 39 34 / 0.1);
  }
  h2 {
    font-size: var(--fs-xl);
    font-weight: var(--fw-heavy);
  }
  .won h2 {
    color: #2c7a4c;
  }
  .lost h2 {
    color: #b8443a;
  }
  header p {
    margin-top: var(--sp-1);
    color: var(--c-ink-2);
    font-size: var(--fs-sm);
    line-height: var(--lh-body);
  }
  .figures {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    margin: 0 var(--sp-6);
    border-top: 1px solid rgb(32 39 34 / 0.08);
    border-bottom: 1px solid rgb(32 39 34 / 0.08);
  }
  .figures div {
    display: grid;
    gap: 2px;
    padding: var(--sp-3) 0;
  }
  dt {
    font-size: var(--fs-xs);
    color: var(--c-ink-2);
    font-weight: var(--fw-semibold);
  }
  dd {
    font-size: var(--fs-xl);
    font-weight: var(--fw-bold);
    white-space: nowrap;
  }
  dd small {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-ink-2);
  }
  .total dd {
    color: var(--c-gold-deep);
  }
  .loser dd {
    color: #b8443a;
  }
  .mods {
    margin: var(--sp-3) var(--sp-6) 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-2);
  }
  .skat {
    display: flex;
    gap: var(--sp-6);
    padding: var(--sp-4) var(--sp-6) var(--sp-5);
  }
  .skat > div {
    display: grid;
    gap: var(--sp-2);
  }
  .skat span {
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    color: var(--c-ink-2);
  }
  .cards {
    display: flex;
    gap: var(--sp-1);
  }
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-4);
    padding: var(--sp-4) var(--sp-6);
    background: #f1eee6;
  }
  .mine {
    display: flex;
    align-items: baseline;
    gap: var(--sp-2);
    font-size: var(--fs-sm);
    color: var(--c-ink-2);
  }
  .mine strong {
    font-size: var(--fs-xl);
    font-weight: var(--fw-heavy);
    color: #b8443a;
  }
</style>
