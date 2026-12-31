import type { TableOptions } from '../src/game/options';
import { play } from '../src/game/engine';
import { id, ids, table } from '../src/game/tests/testing';
import { createCards } from '../src/game/cards';
import type { Action, Cheat, Game } from '../src/game/types';
import { newRoomState } from '../src/server/room';
import { RoomStore } from '../src/server/store';

const NAMES = ['Nicolas', 'Erna', 'Ben', 'Otto', 'Cleo', 'Hilde'];

/** Each browser gets its own tables, because the tests play on them. The code starts with it. */
export const BROWSERS = { chromium: 'C', webkit: 'W' } as const;

export const TABLES = {
  attack: 'BBBB',
  rules: 'BCDL',
  defence: 'DDDD',
  passing: 'FFFF',
  wrongCard: 'GGGG',
  suspicion: 'HHHH',
  tricks: 'JJJJ',
  peeking: 'BCDF',
  peekingStill: 'BCDG',
  hiding: 'BCDH',
  slipping: 'BCDJ',
  lastCard: 'KKKK',
  confessions: 'BCDK',
  clock: 'LLLL',
  dragging: 'MMMM',
  draggedPass: 'NNNN',
  deadLine: 'PPPP',
  quietLine: 'QQQQ',
  leaving: 'RRRR',
  reacting: 'SSSS',
  crowded: 'TTTT',
  choosing: 'VVVV',
  narrow: 'XXXX',
  largeAttack: 'WWWW',
  sideways: 'ZZZZ',
} as const;

const attack = (cards: string): Action => ({ type: 'attack', cards: ids(cards) });
const beat = (card: string, target: string): Action => ({
  type: 'beat',
  card: id(card),
  target: id(target),
});

const sly: Partial<TableOptions> = { cheating: 'anything' };

const defence = () =>
  play(
    table({ hands: ['9c 10d Qh 6s', 'Kc Kd', '8c 8d Js'], attacker: 2, stock: 12 }),
    2,
    attack('8c 8d'),
  );
const opening = () => table({ hands: ['7c 9s Qh', '8s 8h Jc Kd', '6s 6d 10s'], stock: 12 });
const passing = () =>
  play(
    table({ hands: ['8h 6s 7d', 'Kc Kd Ks', '8c Js'], attacker: 2, stock: 12 }),
    2,
    attack('8c'),
  );

// Only two players, so no bot can accuse before the test does.
const peeking = () => table({ hands: ['8c 10s Kd', '7d Qd'], stock: 12, options: sly });

/** One of every way to cheat, so long ago that nobody can point at it any more. */
const unnoticed = (): Cheat[] => {
  const cards = (codes: string) =>
    ids(codes).flatMap((wanted) => createCards(36).filter((card) => card.id === wanted));
  const tricks: Pick<Cheat, 'type' | 'seat' | 'target' | 'cards'>[] = [
    { type: 'wrongCard', seat: 1, target: null, cards: cards('9d') },
    { type: 'hide', seat: 0, target: null, cards: cards('10s') },
    { type: 'slip', seat: 1, target: 0, cards: cards('Kc') },
    { type: 'swapTrump', seat: 0, target: null, cards: cards('6h Ah') },
    { type: 'peek', seat: 0, target: 1, cards: [] },
  ];
  return tricks.map((trick, index) => ({ ...trick, id: index + 1, bout: -1, caughtBy: null }));
};

/** Seat 0 is the person in the browser, the others are bots. */
const GAMES: Record<keyof typeof TABLES, () => Game> = {
  attack: () => table({ hands: ['7c 7d 9s Qh', '8s 8h Jc Kd', '6s 6d 10s'], stock: 12 }),
  rules: () =>
    table({
      hands: ['7c 9s Qh', '8s 8h Jc Kd', '6s 6d 10s'],
      stock: 12,
      options: { passing: false, throwers: 'neighbours', cheating: 'cards', clock: 30 },
    }),
  deadLine: opening,
  quietLine: opening,
  leaving: opening,
  reacting: opening,
  choosing: opening,
  narrow: passing,
  sideways: passing,
  crowded: () => table({ hands: ['7c Qh', '8s 8h', '6s 6d', '9c 9d', 'Js Jd', 'Kc Kd'] }),
  largeAttack: () =>
    play(
      table({
        hands: ['9c 9d 9h 9s 10c 10d 10h 10s Jc Jd Jh Js', 'Qc Qd Qh Qs', '8c 8d 8h 8s 7c'],
        attacker: 2,
        stock: 3,
      }),
      2,
      attack('8c 8d 8h 8s'),
    ),
  defence,
  dragging: defence,
  passing,
  draggedPass: passing,
  wrongCard: () =>
    play(
      table({ hands: ['6s 7d Kd', 'Kc Qd', '8c Js'], attacker: 2, stock: 12, options: sly }),
      2,
      attack('8c'),
    ),
  suspicion: () => {
    // Only two players, so no bot can be faster than the test.
    const start = table({ hands: ['8c 10s Kd', '7d Qd'], stock: 12, options: sly });
    return play(play(start, 0, attack('8c')), 1, beat('7d', '8c'));
  },
  tricks: () => table({ hands: ['8c 10s 6h', '7d Qd', 'Js 9s'], stock: 12, options: sly }),
  peeking,
  peekingStill: peeking,
  hiding: peeking,
  slipping: peeking,
  lastCard: () => table({ hands: ['8c', '7d Qd'] }),
  confessions: () => {
    // From here on it is fair, or the bot could add a trick of its own.
    const game = table({ hands: ['8c', '7d Qd'] });
    game.round.cheats = unnoticed();
    return game;
  },
  clock: () =>
    play(
      table({ hands: ['9c 9d 6s', '8c 8d Js'], attacker: 1, stock: 12, options: { clock: 15 } }),
      1,
      attack('8c 8d'),
    ),
};

/** Saves a table the way the server does. The person's token is the table's code. */
export function saveTable(directory: string, code: string, game: Game): void {
  const { options } = game;
  new RoomStore(directory).save({
    ...newRoomState(code, options),
    game,
    seats: game.round.hands.map((_, seat) =>
      seat === 0
        ? { kind: 'human', name: NAMES[0] ?? '', token: code, standIn: false }
        : { kind: 'bot', name: NAMES[seat] ?? 'Bot' },
    ),
  });
}

export function prepareTables(directory: string): void {
  for (const prefix of Object.values(BROWSERS)) {
    for (const [name, code] of Object.entries(TABLES)) {
      saveTable(directory, prefix + code, GAMES[name as keyof typeof TABLES]());
    }
  }
}
