<script lang="ts">
  import type { Me } from '../../lib/api';
  import { logout } from '../../lib/session';
  import Brand from './Brand.svelte';
  import ProfileMenu from './ProfileMenu.svelte';

  let { me }: { me: Me } = $props();
</script>

<header class="top">
  <Brand />
  <ProfileMenu {me} onLogout={logout} />
</header>

<style>
  @import '../../styles/breakpoints.css';

  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 22px;
    height: 72px;
    padding: 0 var(--sp-7);
  }
  @media (--phone) {
    .top {
      display: none;
    }
  }
</style>
