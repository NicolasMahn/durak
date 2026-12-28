import { createCards, strengthOf, type Card } from './cards';
import { HAND_SIZE, hasEnoughCards, seatsFrom, type Seat, type TableOptions } from './options';
import { dueSeats, faultOf, isCheat, isWrongPlay, playWith, seatAfter, type Fault } from './rules';
import type { Action, Bout, Cheat, Game, Play, Round, TableEvent } from './types';
import { openTricks, publicView, viewFor } from './view';

export class RuleError extends Error {
  constructor(readonly fault: Fault) {
    super(fault);
    this.name = 'RuleError';
  }
}

/** Returns a number in [0, 1), like Math.random. */
export type Random = () => number;

const EVENTS_KEPT = 12;

export function startGame(options: TableOptions, random: Random): Game {
  if (!hasEnoughCards(options)) throw new Error('The deck is too small for this many players.');
  return { options, round: deal(options, 1, random), results: [] };
}

export function startNextRound(game: Game, random: Random): Game {
  if (game.round.bout) throw new Error('The next round starts only after a finished one.');
  return { ...game, round: deal(game.options, game.round.number + 1, random) };
}

/** Plays one move and returns the game after it. Throws a RuleError if the rules forbid it. */
export function play(before: Game, seat: Seat, action: Action): Game {
  const view = viewFor(before, seat);
  const fault = faultOf(view, action);
  const isWrong = isCheat(view, fault);
  if (fault && !isWrong) throw new RuleError(fault);

  const game = copyOf(before);
  const { round } = game;
  const bout = must(round.bout);
  switch (action.type) {
    case 'attack': {
      const type = bout.plays.length === 0 ? 'attack' : 'throwIn';
      const cards = layDown(game, seat, 'attack', action.cards);
      record(round, { type, seat, cards });
      break;
    }
    case 'beat':
      record(round, {
        type: 'beat',
        seat,
        cards: layDown(game, seat, 'beat', [action.card], action.target),
      });
      break;
    case 'transfer':
      record(round, {
        type: 'transfer',
        seat,
        cards: layDown(game, seat, 'transfer', action.cards),
      });
      bout.attacker = seat;
      bout.defender = must(seatAfter(publicView(before), seat));
      bout.attackerIsDone = false;
      break;
    case 'take':
      bout.isTaking = true;
      bout.done = [seat];
      record(round, { type: 'gaveUp', seat });
      break;
    case 'done':
      bout.done.push(seat);
      if (seat === bout.attacker) bout.attackerIsDone = true;
      break;
    case 'accuse':
      accuse(game, seat, action.seat, action.card);
      break;
    case 'hide': {
      const cards = takeFromHand(round, seat, [action.card]);
      round.discard.push(...cards);
      cheat(round, { type: 'hide', seat, cards });
      break;
    }
    case 'slip': {
      const cards = takeFromHand(round, seat, [action.card]);
      handOf(round, action.to).push(...cards);
      cheat(round, { type: 'slip', seat, cards, target: action.to });
      break;
    }
    case 'swapTrump': {
      const [given] = takeFromHand(round, seat, [action.card]);
      const [taken] = round.stock.splice(0, 1, must(given));
      handOf(round, seat).push(must(taken));
      cheat(round, { type: 'swapTrump', seat, cards: [must(given), must(taken)] });
      break;
    }
    case 'peek':
      cheat(round, { type: 'peek', seat, target: action.at });
      break;
  }
  if (isWrong) {
    const { cards } = must(bout.plays.at(-1));
    cheat(round, { type: 'wrongCard', seat, cards });
  }
  // Without cards the attacker has no say, and the others must not wait for it.
  if (handOf(round, bout.attacker).length === 0) bout.attackerIsDone = true;
  updateFinished(round);
  // Whoever only held a slipped card is out once it goes back, and can neither attack nor defend.
  const isMissing = [bout.attacker, bout.defender].some((seat) => round.finished.includes(seat));
  if (isMissing && bout.plays.length === 0) beginAttack(game, bout.number, bout.attacker);
  return game;
}

/** Nobody has anything left to say about this attack, so its cards can go. */
export function isSettled(game: Game): boolean {
  return game.round.bout !== null && dueSeats(publicView(game)).length === 0;
}

/** Clears the table, refills the hands, and begins the next attack or ends the round. */
export function clearTable(before: Game): Game {
  if (!isSettled(before)) throw new Error('This attack is not over yet.');
  const game = copyOf(before);
  const { round, options } = game;
  const bout = must(round.bout);
  const { attacker, defender, isTaking } = bout;

  const cards = bout.plays.flatMap((entry) => entry.cards);
  if (isTaking) {
    handOf(round, defender).push(...cards);
    record(round, { type: 'took', seat: defender, count: cards.length });
  } else {
    round.discard.push(...cards);
    round.hasDefended = true;
    record(round, { type: 'defended', seat: defender });
  }

  const others = seatsFrom(options.players, attacker).filter((seat) => seat !== defender);
  const order = [...others, defender];
  for (const seat of order) {
    const hand = handOf(round, seat);
    while (hand.length < HAND_SIZE && round.stock.length > 0) hand.push(must(round.stock.pop()));
  }
  updateFinished(round, order);

  // Taking the cards costs the defender their turn.
  const [, afterDefender] = seatsFrom(options.players, defender);
  beginAttack(game, bout.number + 1, isTaking ? must(afterDefender) : defender);
  return game;
}

/** Lets `first` attack, or whoever comes next if they are out. Without two players it is over. */
function beginAttack({ options, round, results }: Game, number: number, first: Seat): void {
  const players = seatsFrom(options.players, first).filter(
    (seat) => !round.finished.includes(seat),
  );
  const [attacker, defender] = players;
  if (attacker !== undefined && defender !== undefined) {
    round.bout = newBout(number, attacker, defender, players);
    return;
  }
  round.bout = null;
  const lastOut = options.draw ? null : must(round.finished.at(-1));
  results.push({ durak: attacker ?? lastOut });
}

/** Copies every list a move can change. Cards and moves are never modified, only replaced. */
function copyOf(game: Game): Game {
  const { round } = game;
  return {
    ...game,
    results: [...game.results],
    round: {
      ...round,
      stock: [...round.stock],
      discard: [...round.discard],
      hands: round.hands.map((hand) => [...hand]),
      bout: round.bout && {
        ...round.bout,
        plays: [...round.bout.plays],
        done: [...round.bout.done],
      },
      caught: [...round.caught],
      cheats: [...round.cheats],
    },
  };
}

function layDown(
  { round, options }: Game,
  seat: Seat,
  type: Play['type'],
  ids: readonly number[],
  target: number | null = null,
): Card[] {
  const bout = must(round.bout);
  const cards = takeFromHand(round, seat, ids);
  const { attacker, defender, attackerIsDone } = bout;
  const ranks = new Set(bout.plays.flatMap((entry) => entry.cards.map(({ rank }) => rank)));
  bout.plays.push({ type, seat, cards, target, before: { attacker, defender, attackerIsDone } });
  // A new rank is a new chance to throw something in, and a card to look at closely.
  const isNews = options.cheating !== 'fair' || cards.some(({ rank }) => !ranks.has(rank));
  bout.done = isNews ? [] : bout.done.filter((other) => other !== seat);
  return cards;
}

function accuse(game: Game, by: Seat, seat: Seat, card: number | null): void {
  const { round } = game;
  const { plays } = must(round.bout);
  const isWrong = (index: number) => isWrongPlay(plays, index, round.trump.suit);
  const index =
    card === null
      ? plays.findIndex((entry, position) => entry.seat === seat && isWrong(position))
      : playWith(plays, card);

  if (index >= 0 && isWrong(index)) {
    const wrong = must(plays[index]);
    takeBack(round, index);
    expose(round, by, (cheat) => cheat.type === 'wrongCard' && isAbout(cheat, wrong));
    return;
  }
  const trick =
    card === null ? openTricks(round).findLast((open) => open.seat === seat) : undefined;
  if (trick) {
    undoTrick(round, trick);
    expose(round, by, ({ id }) => id === trick.id);
    return;
  }
  // The penalty comes from under the discard pile when there is nothing left to draw.
  const penalty = round.stock.pop() ?? round.discard.shift();
  if (penalty) handOf(round, by).push(penalty);
  markAsCaught(round, by);
  record(round, { type: 'accusedWrongly', seat, by });
}

/** Undoes a move and every later one. The cards return to whoever played them. */
function takeBack(round: Round, index: number): void {
  const bout = must(round.bout);
  const undone = bout.plays.splice(index);
  for (const { seat, cards } of undone) handOf(round, seat).push(...cards);
  Object.assign(bout, must(undone[0]).before, {
    isTaking: false,
    done: [],
  } satisfies Partial<Bout>);
  // Wrong cards that came later were never really played.
  const [, ...later] = undone;
  round.cheats = round.cheats.filter(
    (cheat) =>
      cheat.type !== 'wrongCard' ||
      cheat.bout !== bout.number ||
      !later.some((entry) => isAbout(cheat, entry)),
  );
}

function isAbout(cheat: Cheat, { cards }: Play): boolean {
  return cheat.cards[0]?.id === cards[0]?.id;
}

/** A card that has moved on since then stays where it is. */
function undoTrick(round: Round, { type, seat, target, cards }: Cheat): void {
  const [card, taken] = cards;
  if (!card) return;
  const hand = handOf(round, seat);
  if (type === 'swapTrump' && taken) {
    if (round.stock[0]?.id !== card.id || !hand.some(({ id }) => id === taken.id)) return;
    round.stock[0] = taken;
    hand.splice(indexOf(hand, taken), 1, card);
    return;
  }
  const place = type === 'slip' ? handOf(round, must(target ?? undefined)) : round.discard;
  if (indexOf(place, card) >= 0) hand.push(...place.splice(indexOf(place, card), 1));
}

function expose(round: Round, by: Seat, isIt: (cheat: Cheat) => boolean): void {
  const cheat = must(round.cheats.findLast(isIt));
  round.cheats = round.cheats.map((other) =>
    other === cheat ? { ...cheat, caughtBy: by } : other,
  );
  markAsCaught(round, cheat.seat);
  record(round, { type: 'caught', seat: cheat.seat, by });
}

function markAsCaught(round: Round, seat: Seat): void {
  if (!round.caught.includes(seat)) round.caught.push(seat);
}

function cheat(
  round: Round,
  { target = null, cards = [], ...cheat }: Pick<Cheat, 'type' | 'seat'> & Partial<Cheat>,
): void {
  round.cheats.push({
    ...cheat,
    id: (round.cheats.at(-1)?.id ?? round.number * 1000) + 1,
    bout: must(round.bout).number,
    target,
    cards,
    caughtBy: null,
  });
}

/**
 * With nothing left to draw, an empty hand is out. A card that comes back brings its player back.
 * `order` decides who was first when several run out at once.
 */
function updateFinished(round: Round, order: Seat[] = round.hands.map((_, seat) => seat)): void {
  const isOut = (seat: Seat) => round.stock.length === 0 && handOf(round, seat).length === 0;
  const before = round.finished;
  const added = order.filter((seat) => isOut(seat) && !before.includes(seat));
  round.finished = [...before.filter(isOut), ...added];
  for (const seat of added) record(round, { type: 'finished', seat });
}

function deal(options: TableOptions, number: number, random: Random): Round {
  const { players, deck } = options;
  const stock = shuffle(createCards(deck), random);
  const trump = must(stock[0]);
  const hands = Array.from({ length: players }, (): Card[] => []);
  for (let card = 0; card < HAND_SIZE; card++) {
    for (const hand of hands) hand.push(must(stock.pop()));
  }
  // The lowest trump begins. Without any trump in the hands, it is a matter of luck.
  const lowest = hands
    .flatMap((hand, seat) => hand.map((card) => ({ card, seat })))
    .filter(({ card }) => card.suit === trump.suit)
    .toSorted((a, b) => strengthOf(a.card) - strengthOf(b.card))[0];
  const attacker = lowest?.seat ?? Math.floor(random() * players);
  const seats = seatsFrom(players, attacker);
  return {
    number,
    trump,
    stock,
    discard: [],
    hands,
    bout: newBout(1, attacker, must(seats[1]), seats),
    hasDefended: false,
    finished: [],
    caught: [],
    cheats: [],
    events: [],
  };
}

function newBout(number: number, attacker: Seat, defender: Seat, players: Seat[]): Bout {
  return {
    number,
    attacker,
    defender,
    attackerIsDone: false,
    plays: [],
    isTaking: false,
    done: [],
    players,
  };
}

function shuffle(cards: Card[], random: Random): Card[] {
  for (let last = cards.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [cards[last], cards[other]] = [must(cards[other]), must(cards[last])];
  }
  return cards;
}

function handOf(round: Round, seat: Seat): Card[] {
  return must(round.hands[seat]);
}

function takeFromHand(round: Round, seat: Seat, ids: readonly number[]): Card[] {
  const hand = handOf(round, seat);
  round.hands[seat] = hand.filter(({ id }) => !ids.includes(id));
  return ids.map((id) => must(hand.find((card) => card.id === id)));
}

function indexOf(cards: readonly Card[], { id }: Card): number {
  return cards.findIndex((card) => card.id === id);
}

/** Leaves out the id, which `record` adds. */
type NewEvent = TableEvent extends infer Event
  ? Event extends TableEvent
    ? Omit<Event, 'id'>
    : never
  : never;

function record(round: Round, event: NewEvent): void {
  const id = (round.events.at(-1)?.id ?? round.number * 1000) + 1;
  round.events = [...round.events, { ...event, id } as TableEvent].slice(-EVENTS_KEPT);
}

function must<T>(value: T | null | undefined): T {
  if (value === undefined || value === null)
    throw new Error('Broken game state: a value that must exist is missing.');
  return value;
}
