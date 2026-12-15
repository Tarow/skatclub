<script lang="ts">
  import { MEDIA } from '../../lib/breakpoints';
  import { DEFAULT_OIDC_PROVIDER_NAME, DISPLAY_NAME_MAX, EMAIL_MAX, USERNAME_MAX, USERNAME_MIN } from '@skat/api';
  import { userTone } from '../../lib/seats';
  import { onMount } from 'svelte';
  import { type Account, type AdminAuth, type Me, api, describeError } from '../../lib/api';
  import { ago } from '../../lib/format';
  import { oidcLinkText } from '../../lib/oidc';
  import { collator, dateFmt, genitive } from '../../lib/format';
  import { m } from '../../paraglide/messages.js';
  import { copyText, reportError, toasts } from '../../lib/toast.svelte';
  import Button from '../../components/ui/Button.svelte';
  import Dialog from '../../components/ui/Dialog.svelte';
  import Disc from '../../components/ui/Disc.svelte';
  import KeyIcon from '../../components/icons/KeyIcon.svelte';
  import Segmented from '../../components/ui/Segmented.svelte';

  let { me, onCount }: { me: Me; onCount: (n: number) => void } = $props();

  let users = $state<Account[]>([]);
  let auth = $state<AdminAuth | null>(null);
  let q = $state('');
  let selectedId = $state<number | null>(null);
  let editName = $state('');
  let editEmail = $state('');
  let editRole = $state<'member' | 'admin'>('member');
  let saving = $state(false);

  let createOpen = $state(false);
  let newName = $state('');
  let newUsername = $state('');
  let newEmail = $state('');
  let newRole = $state<'member' | 'admin'>('member');
  let createError = $state<unknown>(null);

  let otp = $state<{ name: string; username: string; password: string } | null>(null);
  let otpOpen = $state(false);
  let deleteOpen = $state(false);
  let deleteConfirm = $state('');

  onMount(async () => {
    const loaded = await Promise.all([api('GET /api/admin/users'), api('GET /api/admin/auth')]).catch(reportError);
    if (!loaded) return;
    [users, auth] = loaded;
    if (matchMedia(MEDIA.adminColumns).matches) select(users.find((u) => u.id === me.id) ?? users[0]);
  });
  $effect(() => onCount(users.length));

  const provider = $derived(auth?.oidcProviderName.value ?? DEFAULT_OIDC_PROVIDER_NAME);
  const oidcShown = $derived(!!auth?.oidcActive);
  const filtered = $derived(
    users.filter((u) => {
      const s = q.trim().toLowerCase();
      return !s || u.displayName.toLowerCase().includes(s) || u.username.toLowerCase().includes(s);
    }),
  );
  const admins = $derived(users.filter((u) => u.isAdmin).length);
  const selected = $derived(users.find((u) => u.id === selectedId) ?? null);
  const roleLocked = $derived(!!selected && (selected.id === me.id || selected.isEnvAdmin));
  const patch = $derived.by(() => {
    const p: { displayName?: string; email?: string; isAdmin?: boolean } = {};
    if (!selected) return p;
    if (editName.trim() !== selected.displayName) p.displayName = editName;
    if (editEmail.trim().toLowerCase() !== selected.email) p.email = editEmail;
    if ((editRole === 'admin') !== selected.isAdmin) p.isAdmin = editRole === 'admin';
    return p;
  });
  const dirty = $derived(Object.keys(patch).length > 0);

  function select(u: Account | undefined) {
    if (!u) return;
    selectedId = u.id;
    editName = u.displayName;
    editEmail = u.email;
    editRole = u.isAdmin ? 'admin' : 'member';
  }

  function replace(u: Account) {
    users = users.map((x) => (x.id === u.id ? u : x));
  }

  function ways(u: Account) {
    const list: { label: string; oidc: boolean }[] = [];
    if (u.hasPassword) list.push({ label: m.field_password(), oidc: false });
    if (u.oidc.linked) list.push({ label: provider, oidc: true });
    return list;
  }

  function passwordText(u: Account): string {
    if (u.mustChangePassword) return m.adm_pw_otp_unchanged();
    return u.hasPassword ? m.adm_pw_set() : m.acc_pw_not_set();
  }

  function showOtp(r: { user: Account; oneTimePassword: string }) {
    otp = { name: r.user.displayName, username: r.user.username, password: r.oneTimePassword };
    otpOpen = true;
  }

  async function save() {
    if (!selected) return;
    saving = true;
    try {
      const u = await api('PATCH /api/admin/users/:id', { id: selected.id }, patch);
      replace(u);
      select(u);
      toasts.push('success', m.adm_saved());
    } catch (err) {
      reportError(err);
    } finally {
      saving = false;
    }
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    createError = null;
    try {
      const r = await api('POST /api/admin/users', {
        displayName: newName,
        username: newUsername,
        email: newEmail,
        isAdmin: newRole === 'admin',
      });
      users = [...users, r.user].sort((a, b) => collator().compare(a.displayName, b.displayName));
      select(r.user);
      createOpen = false;
      showOtp(r);
      newName = newUsername = newEmail = '';
      newRole = 'member';
    } catch (err) {
      createError = err;
    }
  }

  async function resetPassword() {
    if (!selected) return;
    try {
      const r = await api('POST /api/admin/users/:id/reset-password', { id: selected.id });
      replace(r.user);
      showOtp(r);
    } catch (err) {
      reportError(err);
    }
  }

  async function remove() {
    if (!selected) return;
    try {
      await api('DELETE /api/admin/users/:id', { id: selected.id }, { confirm: deleteConfirm });
      toasts.push('info', m.adm_deleted_toast({ name: genitive(selected.displayName) }));
      users = users.filter((u) => u.id !== selected.id);
      selectedId = null;
      deleteOpen = false;
      deleteConfirm = '';
    } catch (err) {
      reportError(err);
    }
  }
</script>

<div class="users" class:detail-open={selected !== null}>
  <header class="head">
    <h1 class="display">{m.adm_accounts()}</h1>
    <div class="tools">
      <label class="search">
        <span class="sr-only">{m.adm_search_label()}</span>
        <input type="search" bind:value={q} placeholder={m.adm_search()} />
      </label>
      <span class="create">
        <Button variant="primary" size="sm" onclick={() => (createOpen = true)}>{m.adm_create()}</Button>
      </span>
    </div>
  </header>

  {#if auth && !auth.registrationEnabled.value}
    <p class="banner"><span aria-hidden="true"></span>{m.adm_registration_closed()}</p>
  {/if}
  <p class="counts">
    <strong>{m.adm_accounts_n({ n: users.length })}</strong>
    <span>{m.adm_admins({ n: admins })}</span>
  </p>

  <div class="split">
    <div class="panel list" role="group" aria-label={m.adm_accounts()}>
      <div class="row headrow" aria-hidden="true">
        <span>{m.adm_col_account()}</span><span>{m.adm_col_role()}</span><span>{m.adm_col_signin()}</span>
      </div>
      {#each filtered as u (u.id)}
        <button
          type="button"
          class="row"
          class:sel={u.id === selectedId}
          aria-current={u.id === selectedId ? 'true' : undefined}
          onclick={() => select(u)}>
          <span class="who">
            <Disc name={u.displayName} tone={userTone(me.id, u.id)} size={38} />
            <span>
              <strong>
                {u.id === me.id ? m.name_you({ name: u.displayName }) : u.displayName}
                {#if u.isAdmin}<span class="chip ink phone">Admin</span>{/if}
              </strong>
              <small>
                @{u.username}<span class="last">{` · ${ago(u.lastLoginAt)}`}</span>
                <span class="phone">
                  {#each ways(u) as w (w.label)}
                    · {#if w.oidc}<span class="key"><KeyIcon size={14} />{w.label}</span>{:else}{w.label}{/if}
                  {/each}
                </span>
              </small>
            </span>
          </span>
          <span class="role">
            {#if u.isAdmin}<span class="chip ink">Admin</span>{:else}{m.adm_member()}{/if}
            {#if u.mustChangePassword}<span class="chip outline">{m.adm_invited()}</span>{/if}
          </span>
          <span class="ways">
            {#each ways(u) as w, i (w.label)}
              {#if i > 0}<span aria-hidden="true">·</span>{/if}
              {#if w.oidc}<span class="key"><KeyIcon size={14} />{w.label}</span>{:else}{w.label}{/if}
            {/each}
          </span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      {:else}
        <p class="empty">{m.adm_no_match({ q })}</p>
      {/each}
    </div>

    {#if selected}
      <section class="panel detail" aria-label={m.adm_account_label({ name: selected.displayName })}>
        <div class="dtop">
          <button type="button" class="back" onclick={() => (selectedId = null)}>{m.adm_back()}</button>
          <span class="top-save">
            <Button variant="primary" size="sm" disabled={!dirty || saving || !editName.trim()} onclick={save}>
              {m.admin_save_changes()}
            </Button>
          </span>
        </div>
        <div class="dhead">
          <Disc name={selected.displayName} tone={userTone(me.id, selected.id)} size={52} />
          <div>
            <strong>{selected.displayName}</strong>
            <small>
              {m.adm_meta({
                username: selected.username,
                since: dateFmt({ month: 'short', year: 'numeric' }).format(selected.createdAt),
                last: ago(selected.lastLoginAt),
              })}
            </small>
          </div>
        </div>
        <div class="pair">
          <label class="field">
            <span class="field-label">{m.field_display_name()}</span>
            <input bind:value={editName} maxlength={DISPLAY_NAME_MAX} required />
          </label>
          <label class="field">
            <span class="field-label">{m.field_email()}</span>
            <input type="email" bind:value={editEmail} maxlength={EMAIL_MAX} required />
          </label>
        </div>
        <div class="field">
          <span class="field-label">{m.adm_role()}</span>
          {#if roleLocked}
            <p class="locked">
              {selected.isAdmin ? 'Admin' : m.adm_member()} · {selected.isEnvAdmin
                ? m.adm_role_env()
                : m.adm_role_self()}
            </p>
          {:else}
            <Segmented
              bind:value={editRole}
              label={m.adm_role()}
              options={[
                { value: 'member', label: m.adm_member() },
                { value: 'admin', label: 'Admin' },
              ]} />
            {#if auth?.oidcAdminClaim && selected.oidc.linked}
              <span class="field-hint">{m.adm_role_group_hint({ provider })}</span>
            {/if}
          {/if}
        </div>
        <div class="field">
          <span class="field-label">{m.acc_ways()}</span>
          <div class="wbox">
            <div class="way">
              <div>
                <strong>{m.field_password()}</strong>
                <small>{passwordText(selected)}</small>
              </div>
              {#if !selected.isEnvAdmin}
                <Button size="sm" onclick={resetPassword}>
                  {selected.hasPassword ? m.adm_reset() : m.adm_otp()}
                </Button>
              {/if}
            </div>
            {#if oidcShown || selected.oidc.linked}
              <div class="way">
                <div class="wi">
                  <KeyIcon size={18} />
                  <div>
                    <strong>{provider}</strong>
                    <small>{oidcLinkText(selected.oidc)}</small>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        </div>
        <div class="spacer"></div>
        <div class="actions">
          {#if selected.id !== me.id && !selected.isEnvAdmin}
            <button type="button" class="danger outline" onclick={() => (deleteOpen = true)}>{m.adm_delete()}</button>
          {/if}
          <span class="bottom-save">
            <Button variant="primary" block disabled={!dirty || saving || !editName.trim()} onclick={save}>
              {m.admin_save_changes()}
            </Button>
          </span>
        </div>
      </section>
    {/if}
  </div>

  <!-- phone: the create button sits in a bar at the bottom, as on the other phone list screens -->
  <div class="create-bar">
    <Button variant="primary" size="lg" block onclick={() => (createOpen = true)}>{m.adm_create()}</Button>
  </div>
</div>

<Dialog bind:open={createOpen} title={m.adm_new()}>
  <form id="create-user" class="form" onsubmit={create}>
    <label class="field">
      <span class="field-label">{m.field_display_name()}</span>
      <input bind:value={newName} required maxlength={DISPLAY_NAME_MAX} />
    </label>
    <label class="field">
      <span class="field-label">{m.field_username()}</span>
      <input
        bind:value={newUsername}
        required
        minlength={USERNAME_MIN}
        maxlength={USERNAME_MAX}
        pattern={'[\\p{L}\\p{N}_.\\-]+'}
        autocomplete="off" />
    </label>
    <label class="field">
      <span class="field-label">{m.field_email()}</span>
      <input type="email" bind:value={newEmail} required maxlength={EMAIL_MAX} autocomplete="off" />
    </label>
    <div class="field">
      <span class="field-label">{m.adm_role()}</span>
      <Segmented
        bind:value={newRole}
        label={m.adm_role()}
        options={[
          { value: 'member', label: m.adm_member() },
          { value: 'admin', label: 'Admin' },
        ]} />
    </div>
    <p class="note otp-note">
      <KeyIcon size={18} />
      <span>{newName.trim() ? m.adm_new_otp({ name: newName.trim() }) : m.adm_new_otp_anon()}</span>
    </p>
    {#if createError}<p class="field-error" role="alert">{describeError(createError)}</p>{/if}
  </form>
  {#snippet footer()}
    <Button onclick={() => (createOpen = false)}>{m.cancel()}</Button>
    <Button type="submit" form="create-user" variant="primary">{m.adm_create()}</Button>
  {/snippet}
</Dialog>

<Dialog bind:open={otpOpen} title={m.adm_otp()}>
  {#if otp}
    <p class="note">
      {m.adm_otp_note({ name: otp.name })}
    </p>
    <dl class="otp">
      <dt>{m.field_username()}</dt>
      <dd><code>{otp.username}</code></dd>
      <dt>{m.adm_otp()}</dt>
      <dd><code>{otp.password}</code></dd>
    </dl>
  {/if}
  {#snippet footer()}
    <Button onclick={() => otp && copyText(`${otp.username} / ${otp.password}`, m.adm_copied())}>{m.adm_copy()}</Button>
    <Button variant="primary" onclick={() => (otpOpen = false)}>{m.adm_done()}</Button>
  {/snippet}
</Dialog>

<Dialog bind:open={deleteOpen} title={m.adm_delete_title({ name: genitive(selected?.displayName ?? '') })}>
  {#snippet lead()}
    {#if selected}<Disc name={selected.displayName} tone={userTone(me.id, selected.id)} size={56} />{/if}
  {/snippet}
  {#if selected}
    <form id="delete-user" class="form" onsubmit={(e) => (e.preventDefault(), remove())}>
      <p class="note">
        {m.adm_delete_note({ n: selected.handsPlayed })}
      </p>
      <label class="field">
        <span class="field-label">{m.adm_delete_confirm({ username: selected.username })}</span>
        <input bind:value={deleteConfirm} autocomplete="off" />
      </label>
    </form>
  {/if}
  {#snippet footer()}
    <Button onclick={() => (deleteOpen = false)}>{m.cancel()}</Button>
    <button type="submit" form="delete-user" class="danger" disabled={deleteConfirm !== selected?.username}>
      {m.adm_delete_final()}
    </button>
  {/snippet}
</Dialog>

<style>
  @import '../../styles/breakpoints.css';

  .create-bar {
    display: none;
  }
  .users {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--sp-4);
    flex-wrap: wrap;
  }
  h1 {
    font-size: 2.5rem;
    line-height: 1;
  }
  .tools {
    display: flex;
    gap: 10px;
    align-items: center;
  }
  .search input {
    width: 240px;
    height: 46px;
    border-radius: calc(23px * var(--radius-scale));
    font-size: var(--fs-md);
  }
  .banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: calc(18px * var(--radius-scale));
    background: var(--selected);
    font-size: var(--fs-sm);
    font-weight: 600;
    line-height: 1.4;
  }
  .banner span {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--fill);
  }
  .counts {
    display: none;
    justify-content: space-between;
    align-items: baseline;
    padding: 0 4px;
  }
  .counts strong {
    font-size: var(--fs-lg);
    font-weight: 900;
    font-family: var(--font-display);
  }
  .counts span {
    font-size: var(--fs-sm);
    font-weight: 700;
    color: var(--muted);
  }
  .phone,
  .dtop {
    display: none;
  }
  .chip.ink {
    background: var(--fill);
    color: var(--onFill);
    padding: 2px 9px;
    font-size: var(--fs-xs);
    font-weight: 800;
  }
  .chip.outline {
    padding: 1px 8px;
    font-size: var(--fs-xs);
  }
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 420px;
    gap: 20px;
    align-items: start;
  }
  .pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .pair .field {
    min-width: 0;
  }
  .actions {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: 1fr;
    gap: 10px;
  }
  .actions > * {
    height: var(--btn-h);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px;
    min-width: 0;
  }
  .row {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 170px;
    gap: 12px;
    align-items: center;
    min-height: 60px;
    padding: 0 14px;
    border: 0;
    border-bottom: var(--bw-hair) solid var(--divider);
    border-radius: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row.sel {
    border-radius: calc(16px * var(--radius-scale));
    border-bottom-color: transparent;
    background: var(--selected);
    box-shadow: inset 0 0 0 var(--bw) var(--line);
  }
  .headrow {
    min-height: 0;
    padding: 6px 14px;
    border: 0;
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--muted);
    cursor: default;
  }
  .who {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }
  .who > span,
  .dhead div,
  .way > div,
  .wi > div {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .who strong {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--muted);
  }
  .role {
    display: flex;
    gap: 6px;
    align-items: center;
    font-size: 0.875rem;
    font-weight: 600;
  }
  .ways {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  .key {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .chev,
  .back {
    display: none;
  }
  .empty {
    padding: 20px 14px;
    color: var(--muted);
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 20px;
  }
  .dhead {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .dhead strong {
    font-size: 1.5rem;
    font-weight: 900;
    font-family: var(--font-display);
    font-stretch: 110%;
    line-height: 1.1;
  }
  .locked {
    min-height: 46px;
    display: flex;
    align-items: center;
    padding: 0 14px;
    border-radius: calc(15px * var(--radius-scale));
    background: var(--selected);
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted2);
  }
  .wbox {
    padding: 2px 16px;
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
    border-radius: calc(22px * var(--radius-scale));
    background: var(--surface);
  }
  .way {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
  }
  .way :global(.btn) {
    font-size: var(--fs-sm);
  }
  .way + .way {
    border-top: var(--bw-hair) solid var(--divider);
  }
  .way strong {
    font-size: var(--fs-md);
    font-weight: 800;
  }
  .way > .wi {
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }
  .spacer {
    flex: 1;
  }
  .danger {
    height: var(--btn-h);
    padding: 0 18px;
    border: var(--bw) solid var(--alert);
    box-shadow: var(--shadow);
    border-radius: var(--r-pill);
    background: var(--alert);
    /* white on the light themes, the dark surface on the dark themes whose alert is light */
    color: var(--surface);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
  }
  /* the first step only opens the confirmation, so it stays an outline */
  .actions .danger {
    height: var(--btn-h);
  }
  .danger.outline {
    background: var(--surface);
    color: var(--alert);
  }
  .danger:disabled {
    border-color: var(--btn-off-line);
    background: var(--btn-off-bg);
    color: var(--btn-off-text);
    opacity: var(--btn-off-opacity);
    cursor: not-allowed;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .note {
    font-size: var(--fs-md);
    line-height: 1.5;
    color: var(--muted2);
  }
  .otp-note {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 14px;
    border-radius: calc(16px * var(--radius-scale));
    background: var(--selected);
    font-size: var(--fs-sm);
    color: var(--ink);
  }
  .otp {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 16px;
    margin: var(--sp-4) 0 0;
    padding: 14px 16px;
    border-radius: calc(18px * var(--radius-scale));
    background: var(--surface);
    border: var(--bw) solid var(--line);
    box-shadow: var(--shadow);
  }
  .otp dt {
    font-size: var(--fs-sm);
    font-weight: 800;
  }
  .otp dd {
    margin: 0;
  }
  .otp code {
    font-size: var(--fs-lg);
    font-weight: 700;
    user-select: all;
  }

  @media (--single-column) {
    h1 {
      display: none;
    }
    .tools {
      flex-wrap: wrap;
      width: 100%;
    }
    /* phone: the search gets its own row above the list */
    .search {
      flex: 1 0 100%;
    }
    .create {
      display: none;
    }
    .create-bar {
      position: sticky;
      bottom: 0;
      z-index: 1;
      display: block;
      margin: 0 calc(-1 * var(--sp-4)) calc(-1 * var(--sp-4));
      padding: var(--sp-2) var(--sp-4) calc(env(safe-area-inset-bottom) + var(--sp-2));
      border-top: var(--bw-hair) solid var(--divider);
      background: var(--paper);
    }
    .search input {
      width: 100%;
    }
    .counts {
      display: flex;
    }
    .list {
      gap: 8px;
      padding: 0;
      border: 0;
      box-shadow: none;
      background: none;
    }
    .row,
    .row.sel {
      min-height: 64px;
      padding: 8px 14px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(18px * var(--radius-scale));
      background: var(--surface);
    }
    .who strong {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--fs-lg);
    }
    .phone {
      display: inline;
    }
    .chip.phone {
      display: inline-block;
    }
    .last {
      display: none;
    }
    .split {
      grid-template-columns: 1fr;
    }
    .pair,
    .actions {
      grid-auto-flow: row;
      grid-template-columns: 1fr;
    }
    .headrow {
      display: none;
    }
    .row {
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-areas: 'who chev' 'meta chev';
      row-gap: 0;
      padding: 10px 6px;
    }
    .row .who {
      grid-area: who;
    }
    .row .role {
      display: none;
    }
    .row .ways {
      display: none;
    }
    .chev {
      display: block;
      grid-area: chev;
      font-size: var(--fs-xl);
      font-weight: 700;
    }
    .detail-open .head,
    .detail-open .create-bar,
    .detail-open .banner,
    .detail-open .counts,
    .detail-open .list {
      display: none;
    }
    /* phone: the open account is its own screen, saving sits at the top as in the design */
    :global(.admin:has(.detail-open) .phone-head),
    :global(.admin:has(.detail-open) .side) {
      display: none;
    }
    .detail {
      min-height: calc(100dvh - 2 * var(--sp-4) - env(safe-area-inset-top));
      padding: 0;
      border: 0;
      box-shadow: none;
      background: none;
    }
    .dtop {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .back {
      display: grid;
      place-items: center;
      height: var(--tap);
      padding: 0 22px;
      border: var(--bw) solid var(--line);
      box-shadow: var(--shadow);
      border-radius: calc(22px * var(--radius-scale));
      background: var(--surface);
      color: var(--ink);
      font: inherit;
      font-size: var(--fs-md);
      font-weight: 800;
      cursor: pointer;
    }
    .top-save {
      display: block;
    }
    .bottom-save {
      display: none;
    }
  }
</style>
