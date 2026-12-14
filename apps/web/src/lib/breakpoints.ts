/**
 * Media queries the scripts need; they must match the CSS. The layout breakpoints (tokens.css documents them):
 * phone ≤ 760px, desktop ≥ 1024px; some screens switch their columns at 1000px.
 */
export const MEDIA = {
  phone: '(max-width: 760px)',
  /** the admin's user list and detail side by side */
  adminColumns: '(min-width: 1001px)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  finePointer: '(hover: hover) and (pointer: fine)',
} as const;
