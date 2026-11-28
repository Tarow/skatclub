import { crossfade, fly } from 'svelte/transition';
import { cubicOut } from 'svelte/easing';
import { settings } from './settings.svelte';

const [send, receive] = crossfade({
  duration: (d) => (settings.motionOff ? 0 : Math.min(480, Math.max(280, Math.sqrt(d) * 22))),
  easing: cubicOut,
  fallback(node, params) {
    const from = (params as { from?: { x: number; y: number } }).from ?? { x: 0, y: 40 };
    return fly(node, { ...from, duration: settings.motionOff ? 0 : 340, easing: cubicOut, opacity: 0 });
  },
});

type Params = Parameters<typeof send>[1];

/** The card leaving the hand disappears at once; its twin in the trick does the travelling. */
export function sendCard(node: Element, params: Params) {
  const t = send(node, params);
  return () => ({ ...t(), css: () => 'opacity: 0' });
}

/** Incoming card stays fully opaque while it travels, like a real card being placed. */
export function receiveFrom(node: Element, params: { key: string; from: { x: number; y: number } }) {
  const t = receive(node, params as Params);
  return () => {
    const cfg = t();
    const css = cfg.css;
    return css ? { ...cfg, css: (a: number, b: number) => css(a, b).replace(/opacity:[^;]+;/, 'opacity: 1;') } : cfg;
  };
}

export const motion = (ms: number) => (settings.motionOff ? 0 : ms);
