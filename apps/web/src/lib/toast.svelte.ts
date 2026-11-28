export interface Toast {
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
