import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import type { FastifyInstance } from 'fastify';
import WebSocket from 'ws';
import { chooseAction } from '../../game/bot';
import { play } from '../../game/engine';
import { DEFAULT_OPTIONS, type TableOptions } from '../../game/options';
import { dueSeats } from '../../game/rules';
import { id, ids, table } from '../../game/tests/testing';
import type { Action } from '../../game/types';
import { publicView } from '../../game/view';
import {
  CLOSE_UNKNOWN,
  REACTION_PAUSE_MS,
  type ClientMessage,
  type Reaction,
  type Refusal,
  type RoomView,
  type ServerMessage,
} from '../../shared/protocol';
import { buildApp } from '../app';
import { newRoomState, Room } from '../room';

let directory: string;
let app: FastifyInstance;
let address: string;

async function start(botDelayMs = 0) {
  const webDirectory = join(directory, 'web');
  mkdirSync(webDirectory, { recursive: true });
  writeFileSync(join(webDirectory, 'index.html'), 'the page');
  writeFileSync(join(webDirectory, 'icon.svg'), 'the icon');
  app = await buildApp({
    dataDirectory: join(directory, 'rooms'),
    webDirectory,
    botDelayMs,
    awayAfterMs: 0,
  });
  address = await app.listen({ host: '127.0.0.1', port: 0 });
}

beforeEach(async () => {
  directory = mkdtempSync(join(tmpdir(), 'durak-'));
  await start();
});
afterEach(async () => {
  await app.close();
  rmSync(directory, { recursive: true });
});

// The caller names the shape it expects.
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
async function post<T>(path: string, body: unknown): Promise<{ status: number; body: T }> {
  const response = await fetch(address + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: (text ? JSON.parse(text) : null) as T };
}

/** A player as the browser would be: it only knows what the server sent. */
class Client {
  readonly socket: WebSocket;
  room: RoomView | null = null;
  /** What the server said to each request, in order. */
  answers: (Refusal | null)[] = [];
  /** Every reaction with the seat it came from. */
  reactions: [number, Reaction][] = [];
  onRoom: (room: RoomView) => void = () => {};
  #waiting: { until: () => boolean; resolve: () => void }[] = [];

  constructor(code: string, token: string) {
    this.socket = new WebSocket(`${address.replace('http', 'ws')}/api/rooms/${code}/live`);
    this.socket.on('open', () => this.send({ type: 'hello', token }));
    this.socket.on('message', (data: Buffer) => {
      const message = JSON.parse(data.toString()) as ServerMessage;
      if (message.type === 'room') this.room = message.room;
      else if (message.type === 'reaction') this.reactions.push([message.seat, message.reaction]);
      else this.answers.push(message.refusal);
      if (this.room && message.type === 'room') this.onRoom(this.room);
      this.#waiting = this.#waiting.filter(({ until, resolve }) => {
        if (!until()) return true;
        resolve();
        return false;
      });
    });
  }

  /** The table waits for this player and nobody else, so nothing changes until they move. */
  get isAwaited(): boolean {
    const { game, seat } = this.room ?? {};
    const [due, ...others] = game ? dueSeats(game) : [];
    return due !== undefined && due === seat && others.length === 0;
  }

  get refusals(): (Refusal | null)[] {
    return this.answers.filter((refusal) => refusal !== null);
  }

  send(message: ClientMessage, id = randomUUID()) {
    this.socket.send(JSON.stringify({ id, message }));
  }

  play(action: Action) {
    const { round = 0, bout } = this.room?.game ?? {};
    const isOpening = action.type === 'attack' && bout?.plays.length === 0;
    // Chosen by the bot logic, so a wrong card is meant to be one.
    const isCheat = true;
    this.send({ type: 'play', round, bout: bout?.number ?? 0, isOpening, isCheat, action });
  }

  when(until: (client: Client) => boolean): Promise<void> {
    if (until(this)) return Promise.resolve();
    return new Promise((resolve) => this.#waiting.push({ until: () => until(this), resolve }));
  }

  /** Lets the bot logic decide, so a test can play whole rounds over the network. */
  playAlone() {
    this.onRoom = ({ game }) => {
      const action = game && chooseAction(game, Math.random);
      if (action) this.play(action);
    };
    if (this.room) this.onRoom(this.room);
  }

  close(): Promise<void> {
    return new Promise((resolve) => {
      this.socket.once('close', () => resolve());
      this.socket.close();
    });
  }
}

async function open(options: Partial<TableOptions>, ...names: string[]) {
  const [host = 'Anna', ...guests] = names;
  const tokens = names.map(() => randomUUID());
  const { body } = await post<{ code: string }>('/api/rooms', {
    name: host,
    token: tokens[0],
    options: { ...DEFAULT_OPTIONS, ...options },
  });
  for (const [index, name] of guests.entries()) {
    await post(`/api/rooms/${body.code}/players`, { name, token: tokens[index + 1] });
  }
  const clients = tokens.map((token) => new Client(body.code, token));
  await Promise.all(clients.map((client) => client.when(({ room }) => room !== null)));
  return { code: body.code, tokens, clients };
}

const [first, second] = [0, 1];
const isOver = ({ room }: Client) => room?.game?.bout === null;

for (const cheating of ['fair', 'anything'] as const) {
  test(`two people and two bots play two rounds over the network (${cheating})`, async () => {
    const { clients } = await open({ players: 4, cheating }, 'Anna', 'Ben');
    clients[first]?.send({ type: 'start' });
    for (const client of clients) client.playAlone();
    await Promise.all(clients.map((client) => client.when(isOver)));
    for (const client of clients) client.send({ type: 'ready' });
    await Promise.all(clients.map((client) => client.when(({ room }) => room?.game?.round === 2)));
    await Promise.all(clients.map((client) => client.when(isOver)));
    assert.equal(clients[first]?.room?.game?.results.length, 2);
  });
}

test('a player never receives the cards of another player', async () => {
  const { clients } = await open({ players: 3 }, 'Anna', 'Ben', 'Cleo');
  clients[first]?.send({ type: 'start' });
  await Promise.all(clients.map((client) => client.when(({ room }) => room?.game != null)));
  const [anna, ben] = clients.map((client) => client.room?.game);
  assert.ok(anna && ben);
  const visible = JSON.stringify({ ...anna, hand: [] });
  for (const card of ben.hand) {
    assert.ok(!visible.includes(`"id":${card.id},`), `card ${card.id} leaked`);
  }
});

test('a running game survives a restart of the server', async () => {
  const { code, tokens, clients } = await open({ players: 4 }, 'Anna');
  const [anna] = clients;
  anna?.send({ type: 'start' });
  await anna?.when((client) => client.isAwaited);
  const before = anna?.room?.game;
  await app.close();
  await start();
  const back = new Client(code, tokens[first] ?? '');
  await back.when(({ room }) => room?.game != null);
  assert.deepEqual(back.room?.game, before);
});

test('a bot stands in for someone who is gone and steps back when they return', async () => {
  const { code, tokens, clients } = await open({ players: 3 }, 'Anna', 'Ben');
  const [anna, ben] = clients;
  assert.ok(anna && ben);
  anna.send({ type: 'start' });
  await anna.when(({ room }) => room?.game != null);

  anna.send({ type: 'standIn', seat: second });
  await waitFor(() => anna.refusals.includes('playerIsHere'));
  await ben.close();
  await anna.when(({ room }) => room?.seats[second]?.connected === false);
  anna.send({ type: 'standIn', seat: second });
  await anna.when(({ room }) => room?.seats[second]?.standIn === true);

  new Client(code, tokens[second] ?? '');
  await anna.when(({ room }) => room?.seats[second]?.connected === true);
  assert.equal(anna.room?.seats[second]?.standIn, false);
});

test('whoever leaves a running game is replaced by a bot, and a newcomer can take over', async () => {
  const { code, clients } = await open({ players: 3 }, 'Anna', 'Ben', 'Cleo');
  const [anna, ben] = clients;
  assert.ok(anna && ben);
  assert.equal(
    (await post(`/api/rooms/${code}/players`, { name: 'Dora', token: randomUUID() })).status,
    409,
  );
  anna.send({ type: 'start' });
  ben.send({ type: 'leave' });
  await anna.when(({ room }) => room?.seats[second]?.kind === 'bot');
  assert.equal(
    (await post(`/api/rooms/${code}/players`, { name: 'Dora', token: randomUUID() })).status,
    201,
  );
  await anna.when(({ room }) => room?.seats[second]?.name === 'Dora');
});

test('moves against the rules, or for an attack that is over, are answered with the reason', async () => {
  const { clients } = await open({ players: 3 }, 'Anna', 'Ben', 'Cleo');
  clients[first]?.send({ type: 'start' });
  await Promise.all(clients.map((client) => client.when(({ room }) => room?.game != null)));
  const waiting = clients.find((client) => !client.isAwaited);
  assert.ok(waiting);
  waiting.play({ type: 'attack', cards: [waiting.room?.game?.hand[0]?.id ?? 0] });
  await waitFor(() => waiting.refusals.length > 0);
  // The attacks of every round are counted from one, so the round matters as well.
  const now = { round: 1, bout: 1, isOpening: false, isCheat: false };
  for (const before of [{ bout: 0 }, { round: 0 }]) {
    waiting.send({ type: 'play', ...now, ...before, action: { type: 'take' } });
  }
  await waitFor(() => waiting.refusals.length > 2);
  const isDefender = waiting.room?.game?.bout?.defender === waiting.room?.seat;
  const reason = isDefender ? 'youDefend' : 'attackerFirst';
  assert.deepEqual(waiting.refusals, [reason, 'tooLate', 'tooLate']);
});

/** Three people in the middle of a game with 15 seconds to think, and a clock the test moves. */
function withClock(hands: string[], run: (table: ClockedTable) => void, ...moves: Action[]) {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const options: TableOptions = { ...DEFAULT_OPTIONS, clock: 15, cheating: 'cards' };
  const start = table({ hands, options });
  const people = ['Anna', 'Ben', 'Cleo'];
  const room = new Room(
    {
      ...newRoomState('BBBBB', options),
      game: moves.reduce(
        (game, move) => play(game, dueSeats(publicView(game))[0] ?? 0, move),
        start,
      ),
      seats: people.map((name) => ({ kind: 'human', name, token: name, standIn: false })),
    },
    { botDelayMs: 1000, awayAfterMs: 0, onChange: () => {}, onEmpty: () => {} },
  );
  try {
    let latest: RoomView | null = null;
    const watch = (message: ServerMessage) => {
      if (message.type === 'room') latest = message.room;
    };
    for (const name of people) room.connect(name, watch);
    run({
      wait: (ms) => mock.timers.tick(ms),
      react: (name, reaction) => room.react(name, watch, reaction),
      play: (name, action, meant = {}) =>
        room.handle(name, randomUUID(), {
          type: 'play',
          round: 1,
          bout: 1,
          isOpening: false,
          isCheat: false,
          ...meant,
          action,
        }),
      now: () => {
        assert.ok(latest?.game?.bout);
        const { plays, isTaking } = latest.game.bout;
        const cards = plays.flatMap((entry) => entry.cards.map((card) => card.id));
        return { cards, isTaking, msLeft: latest.msLeft };
      },
    });
  } finally {
    room.close();
    mock.timers.reset();
  }
}

interface ClockedTable {
  wait: (ms: number) => void;
  react: (name: string, reaction: Reaction) => void;
  play: (
    name: string,
    action: Action,
    meant?: Partial<Record<'isOpening' | 'isCheat', boolean>>,
  ) => void;
  now: () => { cards: number[]; isTaking: boolean; msLeft: number | null };
}

test('when the time is up, the smallest card is played, and the next person gets their own time', () => {
  withClock(['Kd Ks 6h', '9c Qd', '9s Jc'], ({ wait, now }) => {
    wait(14_000);
    assert.deepEqual(now().cards, []);
    wait(1000);
    assert.deepEqual(now(), { cards: ids('Kd'), isTaking: false, msLeft: 15_000 });
    wait(15_000);
    assert.equal(now().isTaking, true);
  });
});

test('an attack that arrives after the time was up is not thrown in as well', () => {
  withClock(['Kd Ks 6h', '9c Qd', '9s Jc'], ({ wait, play, now }) => {
    wait(15_000);
    const late = () => play('Anna', { type: 'attack', cards: ids('Ks') }, { isOpening: true });
    assert.throws(late, { fault: 'tooLate' });
    assert.deepEqual(now().cards, ids('Kd'));
  });
});

test('a fair move that became a wrong one on its way does not count as cheating', () => {
  withClock(['8c 7s', '7d Qd Kd', '9s Jc'], ({ play, now }) => {
    play('Anna', { type: 'attack', cards: ids('8c') }, { isOpening: true });
    play('Ben', { type: 'beat', card: id('7d'), target: id('8c') }, { isCheat: true });
    play('Cleo', { type: 'accuse', seat: second, card: id('7d') });
    const late: Action = { type: 'attack', cards: ids('7s') };
    assert.throws(() => play('Anna', late), { fault: 'tooLate' });
    assert.deepEqual(now().cards, ids('8c'));
    play('Anna', late, { isCheat: true });
    assert.deepEqual(now().cards, ids('8c 7s'));
  });
});

test('once the attacker is done, the others get the whole time to throw something in', () => {
  const attack: Action = { type: 'attack', cards: ids('8c') };
  const beat: Action = { type: 'beat', card: id('9c'), target: id('8c') };
  withClock(
    ['8c 7s', '9c Qd Kd', '9s Jc'],
    ({ wait, play, now }) => {
      wait(14_000);
      play('Anna', { type: 'done', seen: 2 });
      assert.equal(now().msLeft, 15_000);
    },
    attack,
    beat,
  );
});

test('the cards that end a round stay long enough to be seen', () => {
  withClock(
    ['8c', '9c', 'Jc'],
    ({ wait, now }) => {
      wait(1900);
      assert.deepEqual(now().cards, ids('8c 9c'));
    },
    { type: 'attack', cards: ids('8c') },
    { type: 'beat', card: id('9c'), target: id('8c') },
    { type: 'done', seen: 2 },
    { type: 'done', seen: 2 },
  );
});

test('nobody gets more time because somebody else is done sooner', () => {
  withClock(
    ['8c 7s', '9c Qd Kd', '9s Jc'],
    ({ wait, play, now }) => {
      wait(14_000);
      play('Anna', { type: 'done', seen: 1 });
      assert.equal(now().msLeft, 1000);
    },
    { type: 'attack', cards: ids('8c') },
    { type: 'take' },
  );
});

test('a request that arrives twice counts once', async () => {
  const { code, tokens, clients } = await open({ players: 2 }, 'Anna', 'Ben');
  clients[first]?.send({ type: 'start' });
  await Promise.all(clients.map((client) => client.when(({ room }) => room?.game != null)));
  const seat = clients.findIndex((client) => client.isAwaited);
  const [player, token] = [clients[seat], tokens[seat]];
  assert.ok(player && token);
  const move: ClientMessage = {
    type: 'play',
    round: 1,
    bout: 1,
    isOpening: true,
    isCheat: false,
    action: { type: 'attack', cards: [player.room?.game?.hand[0]?.id ?? 0] },
  };
  const id = randomUUID();
  player.send(move, id);
  await player.when(({ room }) => room?.game?.bout?.plays.length === 1);
  await player.close();

  const back = new Client(code, token);
  await back.when(({ room }) => room !== null);
  back.send(move, id);
  back.send(move);
  await waitFor(() => back.answers.length === 3);
  assert.deepEqual(back.answers, [null, null, 'tooLate'], 'hello, the same, a new one');
});

test('whoever asks for a seat again gets the same one', async () => {
  const { code, clients } = await open({ players: 3 }, 'Anna');
  const ben = { name: 'Ben', token: randomUUID() };
  for (let attempt = 0; attempt < 2; attempt++) {
    assert.equal((await post(`/api/rooms/${code}/players`, ben)).status, 201);
  }
  await clients[first]?.when(({ room }) => room?.seats[second]?.name === 'Ben');
  assert.equal(clients[first]?.room?.seats[2], null);
});

test('leaving ends the other connections to the same seat as well', async () => {
  const { code, tokens, clients } = await open({ players: 3 }, 'Anna', 'Ben');
  const [anna] = clients;
  const otherTab = new Client(code, tokens[first] ?? '');
  await otherTab.when(({ room }) => room !== null);
  anna?.send({ type: 'leave' });
  await clients[second]?.when(({ room }) => room?.seats[first] === null);

  const closed = new Promise((resolve) => otherTab.socket.once('close', resolve));
  otherTab.send({ type: 'ping' });
  assert.equal(await closed, CLOSE_UNKNOWN);
});

test('the others only hear of a connection that stays away', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const room = new Room(newRoomState('BBBBB', DEFAULT_OPTIONS), {
    botDelayMs: 1000,
    awayAfterMs: 6000,
    onChange: () => {},
    onEmpty: () => {},
  });
  try {
    let seats: RoomView['seats'] = [];
    room.join('Anna', 'anna');
    room.join('Ben', 'ben');
    room.connect('anna', (message) => {
      if (message.type === 'room') seats = message.room.seats;
    });
    const isBenHere = () => seats[second]?.connected;
    const drop = room.connect('ben', () => {});
    drop?.();
    mock.timers.tick(5000);
    const dropAgain = room.connect('ben', () => {});
    mock.timers.tick(5000);
    assert.equal(isBenHere(), true, 'back in time');
    dropAgain?.();
    mock.timers.tick(5999);
    assert.equal(isBenHere(), true);
    mock.timers.tick(1);
    assert.equal(isBenHere(), false);
  } finally {
    room.close();
    mock.timers.reset();
  }
});

test('the level of the bots is shared by the table and survives a restart', async () => {
  const { code, tokens, clients } = await open({}, 'Anna', 'Ben');
  clients[first]?.send({ type: 'botLevel', level: 'hard' });
  await clients[second]?.when(({ room }) => room?.botLevel === 'hard');
  await app.close();
  await start();
  const back = new Client(code, tokens[first] ?? '');
  await back.when(({ room }) => room?.botLevel === 'hard');
});

test('a reaction reaches everybody at its own table, whoever is due, and nobody elsewhere', async () => {
  const { clients } = await open({ players: 2 }, 'Anna', 'Ben');
  const { clients: elsewhere } = await open({ players: 2 }, 'Cleo', 'Dora');
  const everybody = [...clients, ...elsewhere];
  for (const [host] of [clients, elsewhere]) host?.send({ type: 'start' });
  await Promise.all(everybody.map((client) => client.when(({ room }) => room?.game != null)));
  const [due, waiting] = clients.toSorted((a, b) => Number(b.isAwaited) - Number(a.isAwaited));
  assert.ok(due?.room && waiting?.room);
  assert.equal(waiting.isAwaited, false);
  const before = due.room;

  // Somebody may claim another seat, but the server knows better.
  const forged = { type: 'react' as const, reaction: 'laugh' as const, seat: before.seat };
  waiting.send(forged);
  await due.when(({ reactions }) => reactions.length === 1);
  due.send({ type: 'react', reaction: 'respect' });
  await Promise.all(
    clients.map((client) => client.when(({ reactions }) => reactions.length === 2)),
  );
  for (const client of clients) {
    assert.deepEqual(client.reactions, [
      [waiting.room.seat, 'laugh'],
      [before.seat, 'respect'],
    ]);
  }
  assert.equal(due.room, before, 'the table itself was not sent again');

  // Whatever was meant for them would have arrived before the answer to a later request.
  for (const client of elsewhere) {
    const answered = client.answers.length;
    client.send({ type: 'ping' });
    await client.when(({ answers }) => answers.length > answered);
    assert.deepEqual(client.reactions, []);
  }
});

test('only the reactions of the game can be sent', async () => {
  const { clients } = await open({ players: 2 }, 'Anna', 'Ben');
  const [anna, ben] = clients;
  assert.ok(anna && ben);
  const closed = new Promise<number>((resolve) => anna.socket.once('close', resolve));
  anna.send({ type: 'react', reaction: 'Hallo' as Reaction });
  assert.equal(await closed, 1008);
  assert.deepEqual(ben.reactions, []);
});

test('reactions are limited per player, are not saved, and never arrive late', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  let saves = 0;
  const room = new Room(newRoomState('BBBBB', DEFAULT_OPTIONS), {
    botDelayMs: 1000,
    awayAfterMs: 6000,
    onChange: () => saves++,
    onEmpty: () => {},
  });
  const listener = () => {
    const seen: Reaction[] = [];
    const send = (message: ServerMessage) => {
      if (message.type === 'reaction') seen.push(message.reaction);
    };
    return { seen, send };
  };
  try {
    room.join('Anna', 'anna');
    room.join('Ben', 'ben');
    const [anna, ben, annaAgain] = [listener(), listener(), listener()];
    room.connect('anna', anna.send);
    room.connect('ben', ben.send);
    const savesBefore = saves;
    room.react('anna', anna.send, 'respect');
    room.react('anna', anna.send, 'slam');
    room.react('ben', ben.send, 'laugh');
    mock.timers.tick(REACTION_PAUSE_MS - 1);
    room.react('anna', anna.send, 'growl');
    mock.timers.tick(1);
    room.react('anna', anna.send, 'fool');
    assert.deepEqual(ben.seen, ['respect', 'laugh', 'fool']);
    assert.equal(saves, savesBefore);

    room.connect('anna', annaAgain.send);
    assert.deepEqual(annaAgain.seen, []);
    mock.timers.tick(REACTION_PAUSE_MS);
    room.react('anna', anna.send, 'facepalm');
    assert.deepEqual(ben.seen, ['respect', 'laugh', 'fool'], 'sent before Anna came back');
    room.react('anna', annaAgain.send, 'sixes');
    assert.deepEqual(ben.seen.at(-1), 'sixes');
  } finally {
    room.close();
    mock.timers.reset();
  }
});

test('a reaction does not stop the clock', () => {
  withClock(['Kd Ks 6h', '9c Qd', '9s Jc'], ({ wait, react, now }) => {
    wait(14_000);
    react('Anna', 'swamped');
    react('Ben', 'laugh');
    assert.deepEqual(now().cards, []);
    wait(1000);
    assert.deepEqual(now().cards, ids('Kd'));
  });
});

test('strangers and nonsense are turned away', async () => {
  const { code } = await open({}, 'Anna');
  const stranger = new Client(code, 'guess');
  const closed = await new Promise<number>((resolve) => stranger.socket.once('close', resolve));
  assert.equal(closed, CLOSE_UNKNOWN);
  assert.equal((await fetch(`${address}/api/rooms/BBBBB`)).status, 404);
  const create = (name: string, options: object) =>
    post('/api/rooms', {
      name,
      token: randomUUID(),
      options: { ...DEFAULT_OPTIONS, ...options },
    });
  assert.equal((await create('', {})).status, 400);
  assert.equal((await create('Anna', { players: 7 })).status, 400);
  assert.equal((await create('Anna', { players: 5, deck: 24 })).status, 400);
});

test('the page answers at the root and at every table, and files stay files', async () => {
  const read = async (path: string) => (await fetch(address + path)).text();
  assert.equal(await read('/'), 'the page');
  assert.equal(await read('/BCDFG'), 'the page');
  assert.equal(await read('/bcdfg'), 'the page');
  assert.equal(await read('/icon.svg'), 'the icon');
  const elsewhere = await fetch(`${address}/admin`, { redirect: 'manual' });
  assert.equal(elsewhere.headers.get('location'), '/');
  assert.equal((await fetch(`${address}/api/nothing`)).status, 404);
});

test('the table closes when the last person leaves', async () => {
  const { code, clients } = await open({}, 'Anna');
  clients[first]?.send({ type: 'leave' });
  await waitFor(async () => (await fetch(`${address}/api/rooms/${code}`)).status === 404);
});

async function waitFor(condition: () => boolean | Promise<boolean>): Promise<void> {
  while (!(await condition())) await new Promise((resolve) => setTimeout(resolve, 10));
}
