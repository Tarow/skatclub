import type { Action } from '@skat/engine';
import type { ClientMessage, ServerMessage, TableView } from '@skat/api';
import { m } from '../paraglide/messages.js';
import { errorText, reviveNames } from './errors';
import { listNames } from './i18n.svelte';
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
      const msg = JSON.parse(e.data, reviveNames) as ServerMessage;
      if (msg.type === 'table') this.table = msg.table;
      else if (msg.type === 'left') {
        this.table = null;
        this.tableId = null;
        location.hash = '#/';
      } else if (msg.type === 'error') toasts.push('error', errorText(msg.code, msg.params));
      else if (msg.type === 'redealt')
        toasts.push('info', m.notice_redealt({ names: listNames(msg.offline), count: msg.offline.length }), 8000);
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
        toasts.push('error', m.error_ws_forbidden());
      } else if (this.tableId !== null) this.retry = setTimeout(() => this.connect(), 1000);
    };
  }

  send(msg: ClientMessage) {
    this.ws?.send(JSON.stringify(msg));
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
