<script lang="ts">
  import type { Me } from '../lib/api';
  import { logout } from '../lib/session';
  import Brand from './Brand.svelte';
  import ProfileMenu from './ProfileMenu.svelte';

  let { me, tone = 'cream' }: { me: Me; tone?: 'cream' | 'cobalt' } = $props();
</script>

<header class="top {tone}">
  <Brand />
  <ProfileMenu {me} variant={tone === 'cobalt' ? 'light' : 'desk'} onLogout={logout} />
</header>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    height: 72px;
    padding: 0 var(--sp-7);
  }
  .cobalt {
    --brand-disc: var(--c-table);
    color: var(--c-on-cobalt);
  }
  @media (max-width: 760px) {
    .top {
      display: none;
    }
  }
</style>
