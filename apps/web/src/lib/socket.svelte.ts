import type { Action, ClientMessage, ServerMessage, TableView } from '@skat/engine';
import { toasts } from './toast.svelte';

const WS_UNAUTHORIZED = 4001;
const WS_FORBIDDEN_ORIGIN = 4003;

class TableSocket {
  table = $state<TableView | null>(null);
  connected = $state(false);
  private ws: WebSocket | null = null;
  private tableId: number | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;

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
      } else if (m.type === 'error') toasts.push('error', m.message);
      else if (m.type === 'notice') toasts.push('info', m.message, 8000);
    };
    ws.onclose = (e) => {
      this.connected = false;
      if (this.ws !== ws) return;
      if (e.code === WS_UNAUTHORIZED) {
        // the session ended (logout elsewhere, password change, expiry): reload into the login screen
        this.close();
        location.reload();
      } else if (e.code === WS_FORBIDDEN_ORIGIN) {
        this.close();
        toasts.push('error', 'Verbindung abgelehnt: falsche Adresse');
      } else if (this.tableId !== null) this.retry = setTimeout(() => this.connect(), 1000);
    };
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
