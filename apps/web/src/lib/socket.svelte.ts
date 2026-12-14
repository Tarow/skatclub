import { links, go } from './routes';
import type { Action } from '@skat/engine';
import { type ClientMessage, type ServerMessage, type TableView, WS_CLOSE } from '@skat/api';
import { m } from '../paraglide/messages.js';
import { errorText, reviveNames } from './errors';
import { listNames } from './format';
import { toasts } from './toast.svelte';

const RETRY_FIRST_MS = 1000;
const RETRY_MAX_MS = 15_000;

class TableSocket {
  table = $state<TableView | null>(null);
  connected = $state(false);
  private ws: WebSocket | null = null;
  private tableId: number | null = null;
  private invite: string | undefined;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private retryMs = RETRY_FIRST_MS;

  /** `invite` is the table's code from a shared link; guests need it to become members */
  join(tableId: number, invite?: string) {
    this.tableId = tableId;
    this.invite = invite;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.sendJoin();
    else this.connect();
  }

  private sendJoin() {
    if (this.tableId !== null) this.send({ type: 'join', tableId: this.tableId, code: this.invite });
  }

  private connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.connected = true;
      this.retryMs = RETRY_FIRST_MS;
      this.sendJoin();
    };
    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data, reviveNames) as ServerMessage;
      if (msg.type === 'table') this.table = msg.table;
      else if (msg.type === 'left') {
        this.table = null;
        this.tableId = null;
        go(links.lobby);
      } else if (msg.type === 'error') {
        toasts.push('error', errorText(msg.code, msg.params));
        // a guest without the invitation never gets the table, so there is nothing to wait for
        if (msg.code === 'invite_required') go(links.lobby);
      } else toasts.push('info', m.notice_redealt({ names: listNames(msg.offline), count: msg.offline.length }), 8000);
    };
    ws.onclose = (e) => {
      this.connected = false;
      if (this.ws !== ws) return;
      if (e.code === WS_CLOSE.unauthorized) {
        // the session ended (logout elsewhere, password change, expiry): reload into the login screen
        this.close();
        location.reload();
      } else if (e.code === WS_CLOSE.forbiddenOrigin) {
        this.close();
        toasts.push('error', m.error_ws_forbidden());
      } else if (this.tableId !== null) {
        this.retry = setTimeout(() => this.connect(), this.retryMs);
        this.retryMs = Math.min(this.retryMs * 2, RETRY_MAX_MS);
      }
    };
  }

  /** a message sent while reconnecting is dropped: the table shown may be stale, so the player acts again */
  send(msg: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
    else toasts.push('error', m.error_ws_offline());
  }

  act(action: Action) {
    this.send({ type: 'action', action });
  }

  close() {
    this.tableId = null;
    this.table = null;
    if (this.retry) clearTimeout(this.retry);
    this.retryMs = RETRY_FIRST_MS;
    const ws = this.ws;
    this.ws = null;
    ws?.close();
  }
}

export const socket = new TableSocket();
