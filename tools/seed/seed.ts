import { type ScoringModeId, type TableSettings, rng } from '@skat/engine';
import type { TableView } from '@skat/api';
import { Bots, play, send } from './bots.ts';
import { type Account, Client, Server } from './client.ts';

const server = new Server(process.env.SEED_URL ?? 'http://127.0.0.1:3210');
const PASSWORD = 'skat-seed-1';
const bots = new Bots(rng(Number(process.env.SEED ?? 7)));

const settings = (seats: number, scoringMode: ScoringModeId): TableSettings => ({
  ramsch: true,
  kontra: true,
  bock: true,
  bockTriggers: { sixtySixty: true, kontraLost: true, value100: true },
  scoringMode,
  seats,
});

async function openTable(name: string, members: Account[], seats: number, scoringMode: ScoringModeId = 'lossesOnly') {
  const host = members[0]!;
  const res = await server.request<{ id: number }>('/api/tables', {
    cookie: host.cookie,
    body: { name, settings: settings(seats, scoringMode) },
  });
  if (res.status !== 200) throw new Error(`cannot open ${name} (${res.status}): ${JSON.stringify(res.body)}`);
  const clients = members.map((a) => new Client(server, a));
  for (const c of clients) {
    await c.open();
    await c.send({ type: 'join', tableId: res.body.id });
    await c.until(() => c.view?.id === res.body.id);
  }
  const all = (t: TableView | null) => t?.members.length === members.length && t.members.every((m) => m.online);
  await Promise.all(clients.map((c) => c.until(() => all(c.view))));
  return { id: res.body.id, clients };
}

/** plays finished hands; the next one is dealt but not played */
async function playHands(clients: Client[], n: number) {
  const host = clients[0]!;
  if (!host.view!.hand) await send(host, { type: 'start' }, clients);
  for (let i = 0; i < n; i++) {
    if (i > 0) await send(host, { type: 'nextHand' }, clients);
    await play(bots, clients);
  }
}

async function main() {
  const health = await server.request('/api/health').catch(() => null);
  if (health?.status !== 200) throw new Error(`no server at ${server.url}; start it or set SEED_URL`);

  const [anna, heinz, kurt, lotte, otto] = await Promise.all(
    ['Anna', 'Heinz', 'Kurt', 'Lotte', 'Otto'].map((n) => server.account(n, PASSWORD)),
  );
  // tables can't be deleted over the API, so a second run would only add duplicates
  if (!anna!.created)
    throw new Error(
      `${server.url} is already seeded. Delete the dev database (apps/server/skat.db*), restart the server and run again.`,
    );
  const done: string[] = [];

  // a long evening: full score sheet and evaluation, then a hand left where it is Anna's turn
  const stamm = await openTable('Stammtisch', [anna!, heinz!, kurt!, lotte!], 4);
  await playHands(stamm.clients, 25);
  const annasTurn = (t: TableView) =>
    t.hand?.phase === 'playing' && t.hand.toAct !== null && t.players[t.hand.toAct] === anna!.id;
  for (let i = 0; i < 6 && !annasTurn(stamm.clients[0]!.view!); i++) {
    await send(stamm.clients[0]!, { type: 'nextHand' }, stamm.clients);
    await play(bots, stamm.clients, annasTurn);
  }
  done.push(`Stammtisch      #/table/${stamm.id}   25+ games, Anna's turn in a running hand`);

  // closed by the host after a short round → archive
  const dienstag = await openTable('Dienstagsrunde', [anna!, heinz!, otto!], 3);
  await playHands(dienstag.clients, 8);
  await send(dienstag.clients[0]!, { type: 'archive' }, dienstag.clients);
  done.push(`Dienstagsrunde  #/table/${dienstag.id}   8 games, archived (manual)`);

  // plus points: a Seeger-Fabian evening, closed → its own line in Meine Statistik
  const seeger = await openTable('Seeger-Runde', [anna!, heinz!, kurt!, lotte!], 4, 'seegerFabian');
  await playHands(seeger.clients, 12);
  await send(seeger.clients[0]!, { type: 'archive' }, seeger.clients);
  done.push(`Seeger-Runde    #/table/${seeger.id}   12 games Seeger-Fabian, archived (manual)`);

  // others playing, left mid-hand → "Laufen gerade"
  const kneipe = await openTable('Kneipe', [heinz!, kurt!, otto!], 3);
  await playHands(kneipe.clients, 4);
  await send(kneipe.clients[0]!, { type: 'nextHand' }, kneipe.clients);
  await play(bots, kneipe.clients, (t) => t.hand?.phase === 'playing' && t.hand.trick.length > 0);
  done.push(`Kneipe          #/table/${kneipe.id}   others mid-hand, to watch`);

  // not started yet, with free seats
  const neu = await openTable('Neuer Tisch', [otto!, lotte!], 4);
  done.push(`Neuer Tisch     #/table/${neu.id}   not started, 2 of 4`);

  for (const c of [...stamm.clients, ...dienstag.clients, ...seeger.clients, ...kneipe.clients, ...neu.clients])
    c.close();

  console.log(`Seeded ${server.url}\n`);
  console.log(`Sign in as Anna / ${PASSWORD} (also Heinz, Kurt, Lotte, Otto)\n`);
  for (const line of done) console.log(`  ${line}`);
  console.log('\nWith everyone gone the running tables show as paused and auto-archive after SKAT_ARCHIVE_AFTER_MS.');
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
