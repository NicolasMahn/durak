import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clearTable, isSettled, play, RuleError, startGame } from '../engine';
import { DEFAULT_OPTIONS } from '../options';
import { dueSeats, type Fault } from '../rules';
import type { Action, Game } from '../types';
import { publicView, viewFor } from '../view';
import { handOf, id, ids, seeded, table } from './testing';

const attack = (cards: string): Action => ({ type: 'attack', cards: ids(cards) });
const beat = (card: string, target: string): Action => ({
  type: 'beat',
  card: id(card),
  target: id(target),
});
const pass = (cards: string): Action => ({ type: 'transfer', cards: ids(cards) });
const take: Action = { type: 'take' };

/** Plays moves in order. `done` fills in what the player has seen. */
function after(game: Game, ...moves: [seat: number, action: Action | 'done'][]): Game {
  return moves.reduce(
    (current, [seat, action]) =>
      play(
        current,
        seat,
        action === 'done' ? { type: 'done', seen: current.round.bout?.plays.length ?? 0 } : action,
      ),
    game,
  );
}

function refuses(fault: Fault, game: Game, seat: number, action: Action | 'done') {
  assert.throws(
    () => after(game, [seat, action]),
    (error) => error instanceof RuleError && error.fault === fault,
    `expected ${fault}`,
  );
}

const due = (game: Game) => dueSeats(publicView(game));

test('everybody gets six cards and the lowest trump begins', () => {
  const { round } = startGame({ ...DEFAULT_OPTIONS, players: 4 }, seeded(3));
  assert.deepEqual(
    round.hands.map((hand) => hand.length),
    [6, 6, 6, 6],
  );
  assert.equal(round.stock.length, 12);
  assert.equal(round.stock[0], round.trump);
  const trumps = round.hands.flat().filter(({ suit }) => suit === round.trump.suit);
  const lowest = trumps.toSorted((a, b) => a.id - b.id)[0];
  assert.ok(lowest && round.hands[round.bout?.attacker ?? -1]?.includes(lowest));
});

test('a card is beaten by a higher one of its suit or by a trump', () => {
  const game = after(table({ hands: ['8c 9c', '7c 9d 10c 6h'] }), [0, attack('8c')]);
  refuses('doesNotBeat', game, 1, beat('7c', '8c'));
  refuses('doesNotBeat', game, 1, beat('9d', '8c'));
  after(game, [1, beat('10c', '8c')]);
  after(game, [1, beat('6h', '8c')]);
});

test('an attack opens with one rank and grows by ranks that lie on the table', () => {
  const game = table({ hands: ['8c 8d 9c Qs', '10c 10d Jd Kd', '9s Qd 7c'] });
  refuses('cardsDiffer', game, 0, attack('8c 9c'));
  refuses('attackerFirst', game, 2, attack('9s'));
  const opened = after(game, [0, attack('8c 8d')], [1, beat('10c', '8c')]);
  refuses('rankNotOnTable', opened, 0, attack('9c'));
  refuses('attackerFirst', opened, 2, attack('7c'));
});

test('the others throw in once the attacker had their say', () => {
  const beaten = after(
    table({ hands: ['8c Qs', '9c Kd Kc', '9s 7c'] }),
    [0, attack('8c')],
    [1, beat('9c', '8c')],
  );
  assert.deepEqual(due(beaten), [0]);
  refuses('attackerFirst', beaten, 2, attack('9s'));
  const thrown = after(beaten, [0, 'done'], [2, attack('9s')]);
  assert.deepEqual(due(thrown), [1]);
  refuses('notBeatenYet', thrown, 0, 'done');
});

test('the others can still throw in after the attacker played their last card', () => {
  const start = table({ hands: ['8c', '9c Kd Ks', '9d 9s Jc'] });
  const beaten = after(start, [0, attack('8c')], [1, beat('9c', '8c')]);
  assert.deepEqual(due(beaten), [2]);
  assert.equal(after(beaten, [2, attack('9d')]).round.bout?.plays.length, 3);
});

test('at a table for neighbours only, the player across cannot throw in', () => {
  const setup = { hands: ['8c 6s', '9c Kd Ks', '9d 7d', '9s 7s'] };
  const moves: Parameters<typeof after>[1][] = [
    [0, attack('8c')],
    [1, beat('9c', '8c')],
    [0, 'done'],
  ];
  const neighbours = after(table({ ...setup, options: { throwers: 'neighbours' } }), ...moves);
  assert.deepEqual(due(neighbours), [2]);
  refuses('onlyNeighbours', neighbours, 3, attack('9s'));
  assert.deepEqual(due(after(table(setup), ...moves)), [2, 3]);
});

test('nobody has to beat more cards than they hold, or more than six', () => {
  refuses('tooManyCards', table({ hands: ['8c 8d', '9c', '7s'] }), 0, attack('8c 8d'));

  const first = table({ hands: ['8c 8d 8s 8h', '9c 9d 9s 9h Kc Kd Ks', '10c'] });
  first.round.hasDefended = false;
  const four = after(
    first,
    [0, attack('8c 8d 8s 8h')],
    [1, beat('9c', '8c')],
    [1, beat('9d', '8d')],
  );
  assert.equal(publicView(four).mostCards, 5);
});

test('a beaten attack goes to the discard pile, and the defender attacks next', () => {
  const game = after(
    table({ hands: ['8c Qs', '9c Kd', '7c 7d'], stock: 10 }),
    [0, attack('8c')],
    [1, beat('9c', '8c')],
    [0, 'done'],
    [2, 'done'],
  );
  assert.ok(isSettled(game));
  const { round } = clearTable(game);
  assert.equal(round.bout?.attacker, 1);
  assert.equal(round.bout?.defender, 2);
  assert.ok(round.discard.some((card) => card.id === id('8c')));
  // The attacker draws first and the defender last, and here the stock does not reach that far.
  assert.deepEqual(
    round.hands.map((hand) => hand.length),
    [6, 2, 6].map((size, seat) => (seat === 1 ? 10 - 5 - 4 + 1 : size)),
  );
});

test('whoever takes the cards is skipped, and gets a few more on top', () => {
  const taking = after(table({ hands: ['8c 8s', '7c Kd', '8d 7d'] }), [0, attack('8c')], [1, take]);
  assert.deepEqual(due(taking), [0, 2]);
  const game = after(taking, [2, attack('8d')]);
  assert.ok(isSettled(game), 'more than two cards would be too many for this hand');
  const { round } = clearTable(game);
  assert.equal(handOf({ ...game, round }, 1), '7c 8c 8d Kd');
  assert.equal(round.bout?.attacker, 2);
  assert.equal(round.bout?.defender, 0);
});

test('an attack can be passed on until the first card is beaten', () => {
  const setup = { hands: ['8c Qs Kc Kd', '8d 9c 8s', '8h 9d 10s'] };
  const game = after(table(setup), [0, attack('8c')]);
  const passed = after(game, [1, pass('8d')]);
  assert.equal(passed.round.bout?.attacker, 1);
  assert.equal(passed.round.bout?.defender, 2);
  assert.deepEqual(due(passed), [2]);

  refuses('rankNotOnTable', game, 1, pass('9c'));
  refuses('alreadyBeating', after(game, [1, beat('9c', '8c')]), 1, pass('8d'));
  refuses(
    'passingIsOff',
    after(table({ ...setup, options: { passing: false } }), [0, attack('8c')]),
    1,
    pass('8d'),
  );
  const twice = after(passed, [2, pass('8h')]);
  assert.equal(twice.round.bout?.defender, 0);
  refuses(
    'tooManyToPassOn',
    after(table({ hands: ['8c', '8d 8s', '9d'] }), [0, attack('8c')]),
    1,
    pass('8d'),
  );
});

test('the last one with cards is the fool', () => {
  const game = after(table({ hands: ['8c', '9d 9s'] }), [0, attack('8c')], [1, take]);
  const over = clearTable(game);
  assert.equal(over.round.bout, null);
  assert.deepEqual(over.results, [{ durak: 1 }]);
});

test('when the last cards meet, the table decides between a draw and the defender', () => {
  const end = (draw: boolean) =>
    clearTable(
      after(
        table({ hands: ['8c', '9c'], options: { draw } }),
        [0, attack('8c')],
        [1, beat('9c', '8c')],
      ),
    ).results;
  assert.deepEqual(end(true), [{ durak: null }]);
  assert.deepEqual(end(false), [{ durak: 1 }]);
});

test('nobody agrees to a move they have not seen', () => {
  const game = after(
    table({ hands: ['8c 9s', '9c Kd Kc', '7c'] }),
    [0, attack('8c')],
    [1, beat('9c', '8c')],
  );
  refuses('tooLate', game, 0, { type: 'done', seen: 1 });
});

const CARDS = { cheating: 'cards' } as const;
const ANYTHING = { cheating: 'anything' } as const;

test('a wrong card stays until somebody points at it, then everything after it goes back', () => {
  const setup = { hands: ['8c 10s', '7d Kd', 'Ks 7c'], options: CARDS };
  const wrong = after(table(setup), [0, attack('8c')], [1, beat('7d', '8c')]);
  assert.deepEqual(due(wrong), [0]);
  const more = after(wrong, [0, 'done'], [2, attack('7c')]);

  const caught = after(more, [0, { type: 'accuse', seat: 1, card: id('7d') }]);
  assert.equal(handOf(caught, 1), '7d Kd');
  assert.equal(handOf(caught, 2), '7c Ks');
  assert.deepEqual(due(caught), [1]);
  assert.deepEqual(caught.round.caught, [1]);
  // From now on this player has to follow the rules.
  refuses('doesNotBeat', caught, 1, beat('7d', '8c'));
});

test('a caught passer has to defend after all', () => {
  const game = after(
    table({ hands: ['8c 10s', '7d Kd', 'Ks 7c'], options: CARDS }),
    [0, attack('8c')],
    [1, pass('Kd')],
    [0, { type: 'accuse', seat: 1, card: id('Kd') }],
  );
  assert.equal(game.round.bout?.defender, 1);
  assert.equal(game.round.bout?.attacker, 0);
});

test('whoever accuses an honest player draws a card and may not cheat any more', () => {
  const game = after(
    table({ hands: ['8c 10s', '9c Kd', 'Ks 7c'], options: CARDS, stock: 5 }),
    [0, attack('8c')],
    [1, beat('9c', '8c')],
    [0, { type: 'accuse', seat: 1, card: id('9c') }],
  );
  assert.equal(game.round.hands[0]?.length, 2);
  assert.deepEqual(game.round.caught, [0]);
  assert.equal(game.round.bout?.plays.length, 2);
  refuses('rankNotOnTable', game, 0, attack('10s'));
});

test('with a wrong last card somebody is out, unless it is noticed in time', () => {
  const game = after(
    table({ hands: ['8c 10s', '7d', 'Ks 7c'], options: CARDS }),
    [0, attack('8c')],
    [1, beat('7d', '8c')],
  );
  assert.deepEqual(game.round.finished, [1]);
  assert.ok(!isSettled(game), 'the others get to look at the card first');
  const caught = after(game, [2, { type: 'accuse', seat: 1, card: id('7d') }]);
  assert.deepEqual(caught.round.finished, []);
  assert.deepEqual(due(caught), [1]);
});

test('the defender sees what is added while they take the cards', () => {
  const taking = after(
    table({ hands: ['8c 10s', '7d Kd', 'Ks 7c'], options: CARDS }),
    [0, attack('8c')],
    [1, take],
  );
  assert.deepEqual(due(taking), [0, 2]);
  const added = after(taking, [2, attack('Ks')]);
  assert.deepEqual(due(added), [0, 1, 2]);
  const caught = after(added, [1, { type: 'accuse', seat: 2, card: id('Ks') }]);
  assert.equal(handOf(caught, 2), '7c Ks');
  assert.deepEqual(caught.round.bout?.isTaking, false);
});

test('tricks happen in secret and can be taken back until the next attack ends', () => {
  const start = table({ hands: ['8c 10s 6h', '9c Kd', 'Ks 7c'], options: ANYTHING, stock: 12 });
  const hidden = after(start, [0, { type: 'hide', card: id('10s') }]);
  assert.equal(handOf(hidden, 0), '8c 6h');
  assert.ok(
    !JSON.stringify(viewFor(hidden, 1)).includes(`"id":${id('10s')},`),
    'the card is not given away',
  );
  assert.equal(viewFor(hidden, 1).glimpses.length, 1);
  refuses('oneTrickPerAttack', hidden, 0, { type: 'hide', card: id('8c') });
  assert.equal(handOf(after(hidden, [1, { type: 'accuse', seat: 0, card: null }]), 0), '8c 10s 6h');

  const slipped = after(start, [0, { type: 'slip', card: id('10s'), to: 2 }]);
  assert.equal(handOf(slipped, 2), '7c 10s Ks');
  assert.equal(handOf(after(slipped, [2, { type: 'accuse', seat: 0, card: null }]), 2), '7c Ks');

  const swapped = after(start, [0, { type: 'swapTrump', card: id('6h') }]);
  assert.equal(handOf(swapped, 0), '8c 10s Ah');
  assert.equal(viewFor(swapped, 1).trump.id, id('6h'));
  const back = after(swapped, [1, { type: 'accuse', seat: 0, card: null }]);
  assert.equal(handOf(back, 0), '8c 10s 6h');
  assert.equal(viewFor(back, 1).trump.id, id('Ah'));

  const bout = (game: Game) =>
    clearTable(after(game, [0, attack('8c')], [1, take], [0, 'done'], [2, 'done']));
  const nextAttack = bout(hidden);
  assert.equal(viewFor(nextAttack, 1).glimpses.length, 1);
  assert.equal(nextAttack.round.bout?.number, 2);
});

test('an accusation that comes second costs nothing', () => {
  const start = table({ hands: ['8c 10s 6h', '9c Kd', 'Ks 7c'], options: ANYTHING, stock: 12 });
  const accusation: Action = { type: 'accuse', seat: 0, card: null };
  const caught = after(start, [0, { type: 'hide', card: id('10s') }], [1, accusation]);
  refuses('tooLate', caught, 2, accusation);
});

test('whoever only held a slipped card is out once it goes back', () => {
  const slipped = after(
    table({ hands: ['7c Kd', '8c', '9s Qh'], options: ANYTHING }),
    [0, attack('7c')],
    [2, { type: 'slip', card: id('9s'), to: 1 }],
    [1, beat('8c', '7c')],
    [0, 'done'],
    [2, 'done'],
  );
  const next = clearTable(slipped);
  assert.equal(next.round.bout?.attacker, 1);
  const caught = after(next, [0, { type: 'accuse', seat: 2, card: null }]);
  assert.deepEqual(caught.round.finished, [1]);
  assert.deepEqual(due(caught), [2]);
  assert.equal(caught.round.bout?.defender, 0);

  const lastTwo = after(
    table({ hands: ['7c Kd 9s', '8c'], options: ANYTHING }),
    [0, attack('7c')],
    [0, { type: 'slip', card: id('9s'), to: 1 }],
    [1, beat('8c', '7c')],
    [0, 'done'],
  );
  const over = after(clearTable(lastTwo), [1, { type: 'accuse', seat: 0, card: null }]);
  assert.equal(over.round.bout, null);
  assert.deepEqual(over.results, [{ durak: 0 }]);
});

test('a trick is told apart from the ones before, even after moves were taken back', () => {
  const game = after(
    table({ hands: ['8c 10s', '7d Kd', 'Ks 7c Jd'], options: ANYTHING }),
    [0, attack('8c')],
    [1, beat('7d', '8c')],
    [0, 'done'],
    [2, attack('Jd')],
    [1, { type: 'peek', at: 0 }],
    [0, { type: 'accuse', seat: 1, card: id('7d') }],
    [2, { type: 'peek', at: 0 }],
    [0, { type: 'accuse', seat: 1, card: null }],
  );
  assert.deepEqual(game.round.caught, [1], 'the other one was not accused');
});

test('only the one who peeks sees the cards, and only during this attack', () => {
  const start = table({ hands: ['8c 10s', '9c Kd', 'Ks 7c'], options: ANYTHING });
  const peeking = after(start, [0, { type: 'peek', at: 1 }]);
  assert.deepEqual(
    viewFor(peeking, 0).peeked?.hand.map((card) => card.id),
    ids('9c Kd'),
  );
  assert.equal(viewFor(peeking, 2).peeked, null);
  const caught = after(peeking, [1, { type: 'accuse', seat: 0, card: null }]);
  assert.equal(viewFor(caught, 0).peeked, null);
  const next = clearTable(after(peeking, [0, attack('8c')], [1, take], [0, 'done'], [2, 'done']));
  assert.equal(viewFor(next, 0).peeked, null);
});

test('a last card cannot vanish, and where only wrong cards are allowed nothing can', () => {
  const start = table({ hands: ['8c', '9c Kd'], options: ANYTHING });
  refuses('keepACard', start, 0, { type: 'hide', card: id('8c') });
  const strict = table({ hands: ['8c 9d', '9c Kd'], options: CARDS });
  refuses('cheatingIsOff', strict, 0, { type: 'hide', card: id('8c') });
  const fair = table({ hands: ['8c 9d', '9c Kd'] });
  refuses('cheatingIsOff', fair, 0, { type: 'accuse', seat: 1, card: null });
});

test('what stayed secret comes out when the round is over', () => {
  const game = after(
    table({ hands: ['8c 10s', '9d 9s'], options: ANYTHING }),
    [0, { type: 'hide', card: id('10s') }],
    [0, attack('8c')],
    [1, take],
    [0, 'done'],
  );
  assert.deepEqual(viewFor(game, 1).confessions, []);
  const [cheat] = viewFor(clearTable(game), 1).confessions;
  assert.equal(cheat?.type, 'hide');
  assert.equal(cheat?.caughtBy, null);
});

test('a move never changes the game it started from', () => {
  const freeze = <T>(value: T): T => {
    if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze);
    return value;
  };
  const start = freeze(
    table({ hands: ['8c 10s 6h', '7d Kd', 'Ks 7c'], options: ANYTHING, stock: 12 }),
  );
  const hidden = freeze(after(start, [0, { type: 'hide', card: id('10s') }]));
  const wrong = freeze(after(hidden, [0, attack('8c')], [1, beat('7d', '8c')]));
  freeze(after(wrong, [0, { type: 'accuse', seat: 1, card: null }]));
  freeze(clearTable(freeze(after(wrong, [0, 'done'], [2, 'done']))));
});
