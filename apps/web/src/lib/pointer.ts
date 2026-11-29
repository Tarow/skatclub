// mouse users read "klicken", touch users "tippen", as in the design's desktop and phone screens
export const finePointer =
  typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;

export const tap = finePointer
  ? { verb: 'klicken', imperative: 'klicke', double: 'Doppelklick', once: 'einmal klicken' }
  : { verb: 'tippen', imperative: 'tippe', double: 'Doppeltipp', once: 'einmal tippen' };
