<script lang="ts">
  import type { Card } from '@skat/engine';
  import { onMount } from 'svelte';
  import { type Account, type AuthConfig, type Me, api } from '../lib/api';
  import { type Locale, locale } from '../lib/i18n.svelte';
  import { DECKS, type DeckId } from '../lib/deck';
  import { finePointer } from '../lib/pointer';
  import { settings } from '../lib/settings.svelte';
  import { reportError, toasts } from '../lib/toast.svelte';
  import { m } from '../paraglide/messages.js';
  import Button from './Button.svelte';
  import Disc from './Disc.svelte';
  import LanguageSwitch from './LanguageSwitch.svelte';
  import PlayingCard from './PlayingCard.svelte';

  let { me, onLogout }: { me: Me; onLogout: () => void } = $props();

  const preview: Card[] = ['CJ', 'HA', 'D10'];
  const blurb: Record<DeckId, () => string> = { french: m.set_blurb_french, german: m.set_blurb_german };
  let cfg = $state<AuthConfig | null>(null);
  let accountCount = $state<number | null>(null);

  onMount(async () => {
    cfg = await api<AuthConfig>('/api/auth/config').catch(reportError);
    if (!cfg || !me.isAdmin) return;
    const users = await api<Account[]>('/api/admin/users').catch(reportError);
    if (!users) return;
    accountCount = users.length;
  });

  const adminSummary = $derived(
    cfg && accountCount !== null
      ? [
          m.set_accounts({ n: accountCount }),
          cfg.registrationEnabled ? m.set_registration_open() : m.set_registration_closed(),
          cfg.oidc.enabled ? m.set_provider_active({ provider: cfg.oidc.providerName }) : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : null,
  );

  function saveLocale(locale: Locale) {
    api('/api/account', { locale }, 'PATCH').catch(() => toasts.push('error', m.set_language_failed(), 7000));
  }

  const ways = $derived(
    [
      `@${me.username}`,
      me.hasPassword ? m.field_password() : null,
      me.oidc.linked ? (cfg?.oidc.providerName ?? 'SSO') : null,
    ]
      .filter(Boolean)
      .join(' · '),
  );
</script>

{#snippet language(where: string)}
  <div class="lang {where}">
    <div class="lang-head">
      <strong>{m.set_language()}</strong>
      <span lang={locale() === 'de' ? 'en' : 'de'}>{m.set_language_other()}</span>
    </div>
    <LanguageSwitch variant="full" signedIn onchange={saveLocale} />
  </div>
{/snippet}

<section class="settings">
  <h1 class="display">{m.set_title()}</h1>

  {@render language('phone-only')}

  <div class="cols">
    <fieldset class="group">
      <div class="legend-row">
        <legend>{m.set_deck()}</legend>
        <span>{m.set_device_only()}</span>
      </div>
      <div class="decks">
        {#each Object.values(DECKS) as d (d.id)}
          <label class="deck" class:on={settings.deckId === d.id}>
            <input
              type="radio"
              class="sr-only"
              name="deck"
              value={d.id}
              checked={settings.deckId === d.id}
              onchange={() => settings.set({ deck: d.id })} />
            <span class="fan" aria-hidden="true">
              {#each preview as c, i (c)}
                <span class="slot" style="--i:{i}"><PlayingCard card={c} deck={d.id} size="xs" /></span>
              {/each}
            </span>
            <span class="meta">
              <strong>{d.id === 'french' ? m.set_deck_french() : m.set_deck_german()}</strong>
              <span>{blurb[d.id]()}</span>
            </span>
            {#if settings.deckId === d.id}<span class="check" aria-hidden="true">✓</span>{/if}
          </label>
        {/each}
      </div>
      <a class="all" href="#/deck">{m.set_all_cards()}</a>
      {@render language('desk-only')}
    </fieldset>

    <div class="col">
      <section class="group" aria-labelledby="s-play">
        <h2 id="s-play">{m.set_play()}</h2>
        <div class="panel list">
          <label class="opt">
            <span>
              <strong>{m.set_reduced()}</strong>
              <small>{m.set_reduced_hint()}</small>
            </span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.reducedMotion}
              onchange={(e) => settings.set({ reducedMotion: e.currentTarget.checked })} />
          </label>
          <label class="opt">
            <span>
              <strong>{finePointer ? m.set_double_click() : m.set_double_tap()}</strong>
              <small>{finePointer ? m.set_double_click_hint() : m.set_double_tap_hint()}</small>
            </span>
            <input
              class="switch"
              type="checkbox"
              role="switch"
              checked={settings.doubleTap}
              onchange={(e) => settings.set({ doubleTap: e.currentTarget.checked })} />
          </label>
        </div>
      </section>

      <section class="group" aria-labelledby="s-account">
        <h2 id="s-account">{m.set_account()}</h2>
        <div class="panel account">
          <span class="avatar"><Disc name={me.displayName} tone="you" size={48} /></span>
          <div>
            <strong>{m.acc_title()}</strong>
            <span>{ways}</span>
          </div>
          <Button size="sm" href="#/account">{m.set_manage()}</Button>
        </div>
        <Button size="sm" onclick={onLogout}>{m.sign_out()}</Button>
      </section>

      {#if me.isAdmin}
        <section class="group" aria-labelledby="s-admin">
          <h2 id="s-admin">{m.set_admin()}</h2>
          <div class="panel account">
            <div>
              <strong>{m.set_admin_title()} <span class="chip">Admin</span></strong>
              <span>{adminSummary ?? m.set_admin_default()}</span>
            </div>
            <Button size="sm" href="#/admin/users">{m.set_open()}</Button>
          </div>
        </section>
      {/if}
    </div>
  </div>
</section>

<style>
  .settings {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  h1 {
    font-size: var(--fs-4xl);
  }
  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: var(--sp-10);
    align-items: start;
  }
  .col {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .lang {
    display: flex;
    flex-direction: column;
    gap: 10px;
    margin-top: 12px;
  }
  .lang :global(.switch-lang) {
    width: 340px;
  }
  .lang-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  .lang-head strong {
    font-size: var(--fs-xl);
    font-weight: 900;
  }
  .lang-head span {
    font-size: 0.8125rem;
    font-weight: 600;
    color: var(--c-text-2);
  }
  .phone-only {
    display: none;
  }
  .legend-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
  }
  legend,
  h2 {
    float: left;
    padding: 0;
    font-size: var(--fs-xl);
    font-weight: 900;
  }
  .legend-row span {
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--c-muted);
  }
  .decks {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 18px;
  }
  .deck {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4) 20px 18px;
    border: 2px solid var(--c-line-soft);
    border-radius: var(--r-card);
    background: var(--c-white);
    cursor: pointer;
  }
  .deck.on {
    border: 3px solid var(--c-ink);
    box-shadow: var(--sh-pop);
  }
  .deck:has(:focus-visible) {
    outline: 3px solid var(--c-cobalt);
    outline-offset: 4px;
  }
  .fan {
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .slot:nth-child(1) {
    transform: rotate(-8deg) translateX(10px);
  }
  .slot:nth-child(2) {
    z-index: 1;
  }
  .slot:nth-child(3) {
    transform: rotate(8deg) translateX(-10px);
  }
  .slot :global(.card) {
    --w: 66px;
  }
  .meta {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .meta strong {
    font-size: var(--fs-xl);
    font-weight: 900;
  }
  .meta span {
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }
  .check {
    position: absolute;
    right: 12px;
    top: 12px;
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 2px solid var(--c-ink);
    border-radius: 50%;
    background: var(--c-you);
    font-size: var(--fs-sm);
    font-weight: 900;
  }
  .all {
    align-self: flex-start;
    display: grid;
    place-items: center;
    height: 48px;
    padding: 0 22px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 24px;
    background: var(--c-white);
    font-size: var(--fs-md);
    font-weight: 800;
    text-decoration: none;
  }
  .list {
    padding: 4px 20px;
  }
  .opt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 0;
    cursor: pointer;
  }
  .opt + .opt {
    border-top: 1.5px solid var(--c-line);
  }
  .opt span {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .opt strong {
    font-size: var(--fs-lg);
    font-weight: 800;
  }
  .opt small {
    font-size: var(--fs-sm);
    line-height: 1.35;
    color: var(--c-muted);
  }
  .account {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    padding: 16px 20px;
  }
  .account div {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .account strong {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-lg);
    font-weight: 800;
  }
  .group > :global(.btn:last-child) {
    align-self: flex-start;
  }
  .account span {
    font-size: var(--fs-sm);
    color: var(--c-muted);
  }

  /* below desktop: one column, as in the phone design */
  @media (max-width: 1000px) {
    .desk-only {
      display: none;
    }
    /* phone: its own card at the top, the title with the other language's name below it */
    .lang.phone-only {
      display: flex;
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin: 0;
      padding: 10px 10px 10px 16px;
      border: var(--bw) solid var(--c-ink);
      border-radius: 24px;
      background: var(--c-white);
    }
    .lang.phone-only .lang-head {
      flex-direction: column;
      gap: 0;
    }
    .lang.phone-only .lang-head strong {
      font-size: 1rem;
      font-weight: 800;
    }
    .lang.phone-only .lang-head span {
      font-size: 0.75rem;
      font-weight: 500;
    }
    .lang.phone-only :global(.switch-lang) {
      width: auto;
    }
    .settings {
      gap: 12px;
      max-width: 36rem;
    }
    .cols {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    .col {
      gap: 12px;
    }
    .decks {
      gap: 10px;
    }
    .deck {
      gap: 10px;
      padding: 12px;
      border-radius: 22px;
    }
    .slot :global(.card) {
      --w: 46px;
    }
    .meta strong {
      font-size: var(--fs-md);
    }
    .meta span {
      font-size: var(--fs-xs);
    }
    .check {
      right: 10px;
      top: 10px;
      width: 26px;
      height: 26px;
    }
    .all {
      align-self: stretch;
    }
    .group h2,
    .avatar {
      display: none;
    }
    .list {
      margin-top: 4px;
      padding: 4px 16px;
    }
    .opt {
      padding: 12px 0;
    }
    .opt strong,
    .account strong {
      font-size: 1rem;
    }
    .opt small,
    .account span {
      font-size: var(--fs-xs);
    }
    .account {
      padding: 12px 16px;
    }
  }
  @media (max-width: 760px) {
    h1 {
      font-size: 2.25rem;
      padding-top: 0;
    }
  }
</style>
