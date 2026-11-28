import type { Action, ClientMessage, ServerMessage, TableView } from '@skat/engine';

class TableSocket {
  table = $state<TableView | null>(null);
  error = $state<string | null>(null);
  connected = $state(false);
  private ws: WebSocket | null = null;
  private tableId: number | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private errorTimer: ReturnType<typeof setTimeout> | null = null;

  join(tableId: number) {
    this.tableId = tableId;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.send({ type: 'join', tableId });
    else this.connect();
  }

  private connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      if (this.tableId !== null) this.send({ type: 'join', tableId: this.tableId });
    };
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data) as ServerMessage;
      if (m.type === 'table') this.table = m.table;
      else if (m.type === 'left') {
        this.table = null;
        this.tableId = null;
        location.hash = '#/';
      } else if (m.type === 'error') this.flash(m.message);
    };
    ws.onclose = () => {
      this.connected = false;
      if (this.ws === ws && this.tableId !== null) this.retry = setTimeout(() => this.connect(), 1000);
    };
  }

  private flash(msg: string) {
    this.error = msg;
    if (this.errorTimer) clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => (this.error = null), 4000);
  }

  send(m: ClientMessage) {
    this.ws?.send(JSON.stringify(m));
  }

  act(action: Action) {
    this.send({ type: 'action', action });
  }

  close() {
    this.tableId = null;
    this.table = null;
    if (this.retry) clearTimeout(this.retry);
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}

export const socket = new TableSocket();
