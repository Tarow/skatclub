<script lang="ts">
  import { onMount } from 'svelte';
  import { type Account, type AdminAuth, type Me, ago, api } from '../../lib/api';
  import { copyText, reportError, toasts } from '../../lib/toast.svelte';
  import Button from '../Button.svelte';
  import Dialog from '../Dialog.svelte';
  import Disc from '../Disc.svelte';
  import KeyIcon from '../KeyIcon.svelte';
  import Segmented from '../Segmented.svelte';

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
  let createError = $state<string | null>(null);

  let otp = $state<{ name: string; username: string; password: string } | null>(null);
  let otpOpen = $state(false);
  let deleteOpen = $state(false);
  let deleteConfirm = $state('');

  const since = new Intl.DateTimeFormat('de-DE', { month: 'short', year: 'numeric' });

  onMount(async () => {
    const loaded = await Promise.all([api<Account[]>('/api/admin/users'), api<AdminAuth>('/api/admin/auth')]).catch(
      reportError,
    );
    if (!loaded) return;
    [users, auth] = loaded;
    if (window.matchMedia('(min-width: 1001px)').matches) select(users.find((u) => u.id === me.id) ?? users[0]);
  });
  $effect(() => onCount(users.length));

  const provider = $derived(auth?.oidcProviderName.value ?? 'SSO');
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
  const dirty = $derived(
    !!selected &&
      (editName.trim() !== selected.displayName ||
        editEmail.trim().toLowerCase() !== selected.email ||
        (editRole === 'admin') !== selected.isAdmin),
  );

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
    return [u.hasPassword ? 'Passwort' : null, u.oidc.linked ? provider : null];
  }

  async function save() {
    if (!selected) return;
    saving = true;
    try {
      const patch: Record<string, unknown> = {};
      if (editName.trim() !== selected.displayName) patch.displayName = editName;
      if (editEmail.trim().toLowerCase() !== selected.email) patch.email = editEmail;
      if ((editRole === 'admin') !== selected.isAdmin) patch.isAdmin = editRole === 'admin';
      const u = await api<Account>(`/api/admin/users/${selected.id}`, patch, 'PATCH');
      replace(u);
      select(u);
      toasts.push('success', 'Änderungen gesichert');
    } catch (err) {
      toasts.push('error', (err as Error).message);
    } finally {
      saving = false;
    }
  }

  async function create(e: SubmitEvent) {
    e.preventDefault();
    createError = null;
    try {
      const r = await api<{ user: Account; oneTimePassword: string }>('/api/admin/users', {
        displayName: newName,
        username: newUsername,
        email: newEmail,
        isAdmin: newRole === 'admin',
      });
      users = [...users, r.user].sort((a, b) => a.displayName.localeCompare(b.displayName, 'de'));
      select(r.user);
      createOpen = false;
      otp = { name: r.user.displayName, username: r.user.username, password: r.oneTimePassword };
      otpOpen = true;
      newName = newUsername = newEmail = '';
      newRole = 'member';
    } catch (err) {
      createError = (err as Error).message;
    }
  }

  async function resetPassword() {
    if (!selected) return;
    try {
      const r = await api<{ user: Account; oneTimePassword: string }>(
        `/api/admin/users/${selected.id}/reset-password`,
        {},
      );
      replace(r.user);
      otp = { name: r.user.displayName, username: r.user.username, password: r.oneTimePassword };
      otpOpen = true;
    } catch (err) {
      toasts.push('error', (err as Error).message);
    }
  }

  async function remove() {
    if (!selected) return;
    try {
      await api(`/api/admin/users/${selected.id}`, { confirm: deleteConfirm }, 'DELETE');
      toasts.push('info', `${selected.displayName}s Konto gelöscht`);
      users = users.filter((u) => u.id !== selected.id);
      selectedId = null;
      deleteOpen = false;
      deleteConfirm = '';
    } catch (err) {
      toasts.push('error', (err as Error).message);
    }
  }
</script>

<div class="users" class:detail-open={selected !== null}>
  <header class="head">
    <h1 class="display">Konten</h1>
    <div class="tools">
      <label class="search">
        <span class="sr-only">Konten suchen</span>
        <input type="search" bind:value={q} placeholder="Suchen …" />
      </label>
      <Button variant="primary" size="sm" onclick={() => (createOpen = true)}>Konto anlegen</Button>
    </div>
  </header>

  {#if auth && !auth.registrationEnabled.value}
    <p class="banner"><span aria-hidden="true"></span>Registrierung ist geschlossen. Neue Konten legst du hier an.</p>
  {/if}
  <p class="counts">
    <span class="chip">{users.length} {users.length === 1 ? 'Konto' : 'Konten'}</span>
    <span class="chip">{admins} {admins === 1 ? 'Admin' : 'Admins'}</span>
  </p>

  <div class="split">
    <div class="panel list" role="group" aria-label="Konten">
      <div class="row headrow" aria-hidden="true">
        <span>Konto</span><span>Rolle · Status</span><span>Anmeldung</span>
      </div>
      {#each filtered as u (u.id)}
        <button
          type="button"
          class="row"
          class:sel={u.id === selectedId}
          aria-current={u.id === selectedId ? 'true' : undefined}
          onclick={() => select(u)}>
          <span class="who">
            <Disc name={u.displayName} tone={u.id === me.id ? 'you' : 'white'} size={38} />
            <span>
              <strong>{u.displayName}{u.id === me.id ? ' (du)' : ''}</strong>
              <small>@{u.username} · {ago(u.lastLoginAt)}</small>
            </span>
          </span>
          <span class="role">
            {#if u.isAdmin}<span class="chip ink">Admin</span>{:else}Mitglied{/if}
            {#if u.mustChangePassword}<span class="chip outline">eingeladen</span>{/if}
          </span>
          <span class="ways">
            {#each ways(u).filter(Boolean) as w, i (w)}
              {#if i > 0}<span aria-hidden="true">·</span>{/if}
              {#if w === provider && u.oidc.linked}<span class="key"><KeyIcon size={14} />{w}</span>{:else}{w}{/if}
            {/each}
          </span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      {:else}
        <p class="empty">Kein Konto passt zu „{q}“.</p>
      {/each}
    </div>

    {#if selected}
      <section class="panel detail" aria-label="Konto {selected.displayName}">
        <button type="button" class="back" onclick={() => (selectedId = null)}>‹ Konten</button>
        <div class="dhead">
          <Disc name={selected.displayName} tone={selected.id === me.id ? 'you' : 'white'} size={64} />
          <div>
            <strong>{selected.displayName}</strong>
            <small>
              @{selected.username} · seit {since.format(selected.createdAt)} · zuletzt {ago(selected.lastLoginAt)}
            </small>
          </div>
        </div>
        <label class="field">
          <span class="field-label">Anzeigename</span>
          <input bind:value={editName} maxlength="40" required />
        </label>
        <label class="field">
          <span class="field-label">E-Mail</span>
          <input type="email" bind:value={editEmail} maxlength="254" required />
        </label>
        <div class="field">
          <span class="field-label">Rolle</span>
          {#if roleLocked}
            <p class="locked">
              {selected.isAdmin ? 'Admin' : 'Mitglied'} · {selected.isEnvAdmin
                ? 'kommt aus der Server-Konfiguration'
                : 'deine eigene Rolle änderst du nicht selbst'}
            </p>
          {:else}
            <Segmented
              bind:value={editRole}
              label="Rolle"
              options={[
                { value: 'member', label: 'Mitglied' },
                { value: 'admin', label: 'Admin' },
              ]} />
            {#if auth?.oidcAdminClaim && selected.oidc.linked}
              <span class="field-hint">Bei der nächsten Anmeldung über {provider} setzt die Gruppe die Rolle neu.</span>
            {/if}
          {/if}
        </div>
        <div class="field">
          <span class="field-label">Anmeldewege</span>
          <div class="wbox">
            <div class="way">
              <div>
                <strong>Passwort</strong>
                <small>
                  {selected.mustChangePassword
                    ? 'Einmal-Passwort · noch nicht geändert'
                    : selected.hasPassword
                      ? 'gesetzt'
                      : 'nicht gesetzt'}
                </small>
              </div>
              {#if !selected.isEnvAdmin}
                <Button size="sm" onclick={resetPassword}>
                  {selected.hasPassword ? 'Zurücksetzen' : 'Einmal-Passwort'}
                </Button>
              {/if}
            </div>
            {#if oidcShown || selected.oidc.linked}
              <div class="way">
                <div class="wi">
                  <KeyIcon size={18} />
                  <div>
                    <strong>{provider}</strong>
                    <small>
                      {selected.oidc.linked
                        ? `verknüpft${selected.oidc.email ? ` · ${selected.oidc.email}` : ''}`
                        : `nicht verknüpft · passiert beim ersten ${provider}-Login über die E-Mail`}
                    </small>
                  </div>
                </div>
              </div>
            {/if}
          </div>
        </div>
        <div class="spacer"></div>
        <hr />
        {#if selected.id !== me.id && !selected.isEnvAdmin}
          <button type="button" class="danger" onclick={() => (deleteOpen = true)}>Konto löschen</button>
        {/if}
        <Button variant="primary" block disabled={!dirty || saving || !editName.trim()} onclick={save}>
          Änderungen sichern
        </Button>
      </section>
    {/if}
  </div>
</div>

<Dialog bind:open={createOpen} title="Neues Konto">
  <form id="create-user" class="form" onsubmit={create}>
    <label class="field">
      <span class="field-label">Anzeigename</span>
      <input bind:value={newName} required maxlength="40" />
    </label>
    <label class="field">
      <span class="field-label">Benutzername</span>
      <input
        bind:value={newUsername}
        required
        minlength="2"
        maxlength="24"
        pattern={'[\\p{L}\\p{N}_.\\-]+'}
        autocomplete="off" />
      <span class="field-hint">Damit meldet sich {newName.trim() || 'die Person'} an. Buchstaben, Ziffern, _ . -</span>
    </label>
    <label class="field">
      <span class="field-label">E-Mail</span>
      <input type="email" bind:value={newEmail} required maxlength="254" autocomplete="off" />
    </label>
    <div class="field">
      <span class="field-label">Rolle</span>
      <Segmented
        bind:value={newRole}
        label="Rolle"
        options={[
          { value: 'member', label: 'Mitglied' },
          { value: 'admin', label: 'Admin' },
        ]} />
    </div>
    <p class="note">
      {newName.trim() || 'Das neue Konto'} bekommt ein Einmal-Passwort.{oidcShown
        ? ` Meldet sich ${newName.trim() || 'die Person'} mit ${provider} und derselben E-Mail an, wird das Konto automatisch verknüpft.`
        : ' Beim ersten Anmelden wird es durch ein eigenes ersetzt.'}
    </p>
    {#if createError}<p class="field-error" role="alert">{createError}</p>{/if}
  </form>
  {#snippet footer()}
    <Button onclick={() => (createOpen = false)}>Abbrechen</Button>
    <Button type="submit" form="create-user" variant="primary">Konto anlegen</Button>
  {/snippet}
</Dialog>

<Dialog bind:open={otpOpen} title="Einmal-Passwort">
  {#if otp}
    <p class="note">
      Gib {otp.name} diese Zugangsdaten. Das Passwort wird nur jetzt angezeigt und muss beim ersten Anmelden ersetzt werden.
    </p>
    <dl class="otp">
      <dt>Benutzername</dt>
      <dd><code>{otp.username}</code></dd>
      <dt>Einmal-Passwort</dt>
      <dd><code>{otp.password}</code></dd>
    </dl>
  {/if}
  {#snippet footer()}
    <Button onclick={() => otp && copyText(`${otp.username} / ${otp.password}`, 'Kopiert')}>Kopieren</Button>
    <Button variant="primary" onclick={() => (otpOpen = false)}>Fertig</Button>
  {/snippet}
</Dialog>

<Dialog bind:open={deleteOpen} title="{selected?.displayName ?? ''}s Konto löschen?">
  {#if selected}
    <form id="delete-user" class="form" onsubmit={(e) => (e.preventDefault(), remove())}>
      <p class="note">
        {selected.displayName} kann sich danach nicht mehr anmelden. Die Spiele bleiben in Liste und Statistik, dort steht
        dann „{selected.displayName} (gelöscht)“. Das lässt sich nicht rückgängig machen.
      </p>
      <label class="field">
        <span class="field-label">Zum Bestätigen „{selected.username}“ eingeben</span>
        <input bind:value={deleteConfirm} autocomplete="off" />
      </label>
    </form>
  {/if}
  {#snippet footer()}
    <Button onclick={() => (deleteOpen = false)}>Abbrechen</Button>
    <button type="submit" form="delete-user" class="danger" disabled={deleteConfirm !== selected?.username}>
      Endgültig löschen
    </button>
  {/snippet}
</Dialog>

<style>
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
    border-radius: 23px;
    font-size: var(--fs-md);
  }
  .banner {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border-radius: 18px;
    background: var(--c-chip);
    font-size: var(--fs-sm);
    font-weight: 600;
    line-height: 1.4;
  }
  .banner span {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--c-ink);
  }
  .counts {
    display: none;
    gap: 8px;
  }
  .chip.ink {
    background: var(--c-ink);
    color: var(--c-white);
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
    grid-template-columns: minmax(0, 1fr) 380px;
    gap: 20px;
    align-items: start;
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
    border-bottom: 1.5px solid var(--c-line);
    border-radius: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .row.sel {
    border-radius: 16px;
    border-bottom-color: transparent;
    background: var(--c-chip);
    box-shadow: inset 0 0 0 var(--bw) var(--c-ink);
  }
  .headrow {
    min-height: 0;
    padding: 6px 14px;
    border: 0;
    font-size: var(--fs-xs);
    font-weight: 700;
    color: var(--c-muted);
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
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--c-muted);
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
    color: var(--c-muted);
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
    font-size: var(--fs-2xl);
    font-weight: 900;
    font-stretch: 110%;
    line-height: 1.1;
  }
  .locked {
    min-height: 46px;
    display: flex;
    align-items: center;
    padding: 0 14px;
    border-radius: 15px;
    background: var(--c-chip);
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--c-text-2);
  }
  .wbox {
    padding: 2px 16px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 22px;
    background: var(--c-white);
  }
  .way {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 0;
  }
  .way + .way {
    border-top: 1.5px solid var(--c-line);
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
  hr {
    width: 100%;
    margin: 0;
    border: 0;
    border-top: 1.5px solid var(--c-line);
  }
  .danger {
    height: 50px;
    padding: 0 18px;
    border: var(--bw) solid var(--c-ink);
    border-radius: 25px;
    background: var(--c-tomato);
    color: var(--c-ink);
    font: inherit;
    font-size: var(--fs-md);
    font-weight: 800;
    white-space: nowrap;
    cursor: pointer;
  }
  .danger:disabled {
    background: transparent;
    border-style: dashed;
    border-color: var(--c-disabled);
    color: var(--c-muted);
    cursor: default;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .note {
    font-size: var(--fs-sm);
    line-height: 1.45;
    color: var(--c-muted);
  }
  .otp {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 16px;
    margin: var(--sp-4) 0 0;
    padding: 14px 16px;
    border-radius: 18px;
    background: var(--c-white);
    border: var(--bw) solid var(--c-ink);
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

  @media (max-width: 1000px) {
    h1 {
      display: none;
    }
    .tools {
      width: 100%;
    }
    .search {
      flex: 1;
    }
    .search input {
      width: 100%;
    }
    .counts {
      display: flex;
    }
    .split {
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
    .detail-open .banner,
    .detail-open .counts,
    .detail-open .list {
      display: none;
    }
    .back {
      display: block;
      align-self: flex-start;
      border: 0;
      background: none;
      padding: 0;
      font: inherit;
      font-weight: 700;
      color: var(--c-muted);
      cursor: pointer;
    }
  }
</style>
