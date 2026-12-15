/**
 * Media queries the scripts need; the layout widths must match styles/breakpoints.css.
 */
export const MEDIA = {
  phone: '(max-width: 760px)',
  /** the admin's user list and detail side by side */
  adminColumns: '(min-width: 1001px)',
  reducedMotion: '(prefers-reduced-motion: reduce)',
  finePointer: '(hover: hover) and (pointer: fine)',
} as const;
