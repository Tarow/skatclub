<script lang="ts">
  let { size = 22 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style="flex:none">
  <circle cx="8" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2.5" />
  <path
    d="M12.5 12H21M18 12v3.5M21 12v2.5"
    fill="none"
    stroke="currentColor"
    stroke-width="2.5"
    stroke-linecap="round" />
</svg>
