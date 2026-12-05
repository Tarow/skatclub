import { m } from '../paraglide/messages.js';

interface Toast {
  id: number;
  kind: 'error' | 'info' | 'success';
  text: string;
}

class Toasts {
  items = $state<Toast[]>([]);
  private seq = 0;

  push(kind: Toast['kind'], text: string, ms = 4500) {
    const id = ++this.seq;
    this.items = [...this.items.filter((t) => t.text !== text), { id, kind, text }].slice(-3);
    setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number) {
    this.items = this.items.filter((t) => t.id !== id);
  }
}

export const toasts = new Toasts();

/** toasts a failed request; use as `.catch(reportError)` */
export function reportError(e: unknown): null {
  toasts.push('error', e instanceof Error ? e.message : String(e));
  return null;
}

export async function copyText(text: string, success?: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    if (success) toasts.push('success', success);
    return true;
  } catch {
    toasts.push('error', m.error_copy_failed());
    return false;
  }
}

/** copies and shows `copied` briefly instead of a toast, for buttons that change their label */
export class CopyFeedback {
  copied = $state(false);

  async copy(text: string) {
    if (!(await copyText(text))) return;
    this.copied = true;
    setTimeout(() => (this.copied = false), 1800);
  }
}
