// Runs the bots off the main thread: a strong bot searches for up to a few seconds per decision.
import { parentPort } from 'node:worker_threads';
import { type FromWorker, type ToWorker, BotPool } from './botPool.ts';

const pool = new BotPool();
const port = parentPort!;
port.on('message', (m: ToWorker) => {
  if ('forget' in m) return pool.forget(m.forget);
  let reply: FromWorker;
  try {
    reply = { id: m.id, action: pool.think(m.key, m.level, m.obs) };
  } catch (e) {
    reply = { id: m.id, error: e instanceof Error ? (e.stack ?? e.message) : String(e) };
  }
  port.postMessage(reply);
});
