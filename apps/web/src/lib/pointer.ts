// mouse users read "klicken", touch users "tippen", as in the design's desktop and phone screens
export const finePointer =
  typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;
