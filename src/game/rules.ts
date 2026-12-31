import { beats, type Card, type Suit } from './cards';
import { seatsFrom, type Seat } from './options';
import type { Action, Play, PlayerView, PublicView } from './types';

/** Why a move is not allowed. */
export type Fault =
  | 'roundIsOver'
  | 'cardNotInHand'
  | 'nothingChosen'
  | 'youDefend'
  | 'youDoNotDefend'
  | 'attackerFirst'
  | 'onlyNeighbours'
  | 'youAreOut'
  | 'tooManyCards'
  | 'cardsDiffer'
  | 'rankNotOnTable'
  | 'doesNotBeat'
  | 'cardIsGone'
  | 'alreadyTaking'
  | 'nothingToTake'
  | 'passingIsOff'
  | 'alreadyBeating'
  | 'tooManyToPassOn'
  | 'notBeatenYet'
  | 'tooLate'
  | 'cheatingIsOff'
  | 'mustPlayFair'
  | 'oneTrickPerAttack'
  | 'keepACard'
  | 'notAPlayer'
  | 'needsTrump'
  | 'trumpIsGone';

/** Where cheating is allowed, a card may break these rules. Nothing may break the others. */
const WRONG_CARD: ReadonlySet<Fault> = new Set(['cardsDiffer', 'rankNotOnTable', 'doesNotBeat']);

export interface Pair {
  attack: Card;
  attacker: Seat;
  beat: Card | null;
}

export function pairsOf(plays: readonly Play[]): Pair[] {
  const pairs: Pair[] = [];
  for (const { type, seat, cards, target } of plays) {
    if (type !== 'beat') {
      for (const attack of cards) pairs.push({ attack, attacker: seat, beat: null });
      continue;
    }
    const pair = pairs.find(({ attack }) => attack.id === target);
    if (pair) pair.beat = cards[0] ?? null;
  }
  return pairs;
}

export function openCards(plays: readonly Play[]): Card[] {
  return pairsOf(plays).flatMap(({ attack, beat }) => (beat ? [] : [attack]));
}

/** How many cards the attack can still grow by. Nobody has to beat more cards than they hold. */
export function roomForCards(view: PublicView): number {
  const { bout, mostCards, handSizes } = view;
  if (!bout) return 0;
  const pairs = pairsOf(bout.plays);
  const free = (handSizes[bout.defender] ?? 0) - openCards(bout.plays).length;
  return Math.max(0, Math.min(mostCards - pairs.length, free));
}

/** The next seat in playing order that still takes part. */
export function seatAfter(
  { options, finished }: Pick<PublicView, 'options' | 'finished'>,
  seat: Seat,
): Seat | null {
  const [, ...others] = seatsFrom(options.players, seat);
  return others.find((other) => !finished.includes(other)) ?? null;
}

function mayThrowIn(view: PublicView, seat: Seat): boolean {
  const { bout, options } = view;
  if (!bout || seat === bout.defender) return false;
  return (
    options.throwers === 'all' || seat === bout.attacker || seat === seatAfter(view, bout.defender)
  );
}

/**
 * Who the game is waiting for. With cheaters around, everybody who was in the attack has to agree
 * before the cards disappear, so there is always time to look at them.
 */
export function dueSeats(view: PublicView): Seat[] {
  const { bout, options, handSizes } = view;
  if (!bout) return [];
  if (bout.plays.length === 0) return [bout.attacker];
  if (!bout.isTaking && openCards(bout.plays).length > 0) return [bout.defender];

  const hasRoom = roomForCards(view) > 0;
  const asked = bout.players.filter((seat) => {
    if (bout.done.includes(seat)) return false;
    // A defender who takes the cards wants to see what was added to them.
    if (options.cheating !== 'fair') return seat !== bout.defender || bout.isTaking;
    return hasRoom && mayThrowIn(view, seat) && (handSizes[seat] ?? 0) > 0;
  });
  const attackerGoesFirst =
    !bout.isTaking && !bout.attackerIsDone && hasRoom && asked.includes(bout.attacker);
  return attackerGoesFirst ? [bout.attacker] : asked;
}

/** The same rules decide on the server, in the bots, and in the browser before a card is played. */
// eslint-disable-next-line complexity
export function faultOf(view: PlayerView, action: Action): Fault | null {
  const { bout, seat } = view;
  if (!bout) return 'roundIsOver';
  if (!bout.players.includes(seat)) return 'youAreOut';
  const isDefender = seat === bout.defender;

  switch (action.type) {
    case 'attack':
      return attackFault(view, action.cards);
    case 'beat': {
      if (!isDefender) return 'youDoNotDefend';
      if (bout.isTaking) return 'alreadyTaking';
      const [card] = cardsInHand(view, [action.card]) ?? [];
      if (!card) return 'cardNotInHand';
      const target = openCards(bout.plays).find(({ id }) => id === action.target);
      if (!target) return 'cardIsGone';
      return beats(card, target, view.trump.suit) ? null : 'doesNotBeat';
    }
    case 'transfer':
      return transferFault(view, action.cards);
    case 'take':
      if (!isDefender) return 'youDoNotDefend';
      if (bout.isTaking) return 'alreadyTaking';
      return openCards(bout.plays).length === 0 ? 'nothingToTake' : null;
    case 'done':
      if (bout.plays.length === 0) return 'nothingChosen';
      if (action.seen !== bout.plays.length) return 'tooLate';
      return waitingFault(view);
    case 'accuse':
      if (view.options.cheating === 'fair') return 'cheatingIsOff';
      if (action.seat === seat || !bout.players.includes(action.seat)) return 'notAPlayer';
      if (action.card !== null) return playWith(bout.plays, action.card) >= 0 ? null : 'cardIsGone';
      return isExposed(view, action.seat) ? 'tooLate' : null;
    default:
      return trickFault(view, action);
  }
}

/** Whoever was caught has to play fair, so without a new find an accusation only came second. */
function isExposed({ bout, caught, glimpses, trump }: PlayerView, seat: Seat): boolean {
  const plays = bout?.plays ?? [];
  const isGuilty =
    glimpses.some((glimpse) => glimpse.seat === seat) ||
    plays.some((entry, index) => entry.seat === seat && isWrongPlay(plays, index, trump.suit));
  return caught.includes(seat) && !isGuilty;
}

/** Why a player cannot pass right now. */
function waitingFault(view: PlayerView): Fault | null {
  const { bout, seat } = view;
  const due = dueSeats(view);
  if (due.includes(seat)) return null;
  if (seat === bout?.defender) return 'youDefend';
  if (bout && due.includes(bout.defender) && !bout.isTaking) return 'notBeatenYet';
  return due.length > 0 ? 'attackerFirst' : 'tooLate';
}

function attackFault(view: PlayerView, ids: readonly number[]): Fault | null {
  const { bout, seat } = view;
  if (!bout) return 'roundIsOver';
  if (seat === bout.defender) return 'youDefend';
  const isOpening = bout.plays.length === 0;
  if (isOpening && seat !== bout.attacker) return 'attackerFirst';
  if (!mayThrowIn(view, seat)) return 'onlyNeighbours';
  if (seat !== bout.attacker && !bout.attackerIsDone && !bout.isTaking) return 'attackerFirst';
  const cards = cardsInHand(view, ids);
  if (!cards) return 'cardNotInHand';
  if (cards.length === 0) return 'nothingChosen';
  if (cards.length > roomForCards(view)) return 'tooManyCards';
  if (!isOpening) return fitsTable(bout.plays, cards) ? null : 'rankNotOnTable';
  return haveOneRank(cards) ? null : 'cardsDiffer';
}

function transferFault(view: PlayerView, ids: readonly number[]): Fault | null {
  const { bout, seat, options, handSizes, mostCards } = view;
  if (!bout) return 'roundIsOver';
  if (!options.passing) return 'passingIsOff';
  if (seat !== bout.defender) return 'youDoNotDefend';
  if (bout.isTaking) return 'alreadyTaking';
  if (bout.plays.length === 0) return 'nothingToTake';
  if (bout.plays.some(({ type }) => type === 'beat')) return 'alreadyBeating';
  const cards = cardsInHand(view, ids);
  if (!cards) return 'cardNotInHand';
  if (cards.length === 0) return 'nothingChosen';
  const next = seatAfter(view, seat);
  const count = openCards(bout.plays).length + cards.length;
  if (next === null || count > mostCards || count > (handSizes[next] ?? 0)) {
    return 'tooManyToPassOn';
  }
  return fitsTable(bout.plays, cards) ? null : 'rankNotOnTable';
}

function trickFault(
  view: PlayerView,
  action: Extract<Action, { type: 'hide' | 'slip' | 'swapTrump' | 'peek' }>,
): Fault | null {
  const { bout, seat, options, hand, handSizes, stock, trump } = view;
  if (options.cheating !== 'anything') return 'cheatingIsOff';
  if (!mayCheat(view)) return 'mustPlayFair';
  if (view.hasTricked) return 'oneTrickPerAttack';
  const isPlayer = (other: Seat) =>
    other !== seat && bout?.players.includes(other) === true && (handSizes[other] ?? 0) > 0;

  if (action.type === 'peek') return isPlayer(action.at) ? null : 'notAPlayer';
  const [card] = cardsInHand(view, [action.card]) ?? [];
  if (!card) return 'cardNotInHand';
  if (action.type === 'swapTrump') {
    if (stock === 0) return 'trumpIsGone';
    return card.suit === trump.suit ? null : 'needsTrump';
  }
  // Whoever could make their last card disappear would win before anybody can react.
  if (hand.length < 2) return 'keepACard';
  return action.type === 'slip' && !isPlayer(action.to) ? 'notAPlayer' : null;
}

export function mayCheat(view: PlayerView): boolean {
  return view.options.cheating !== 'fair' && !view.caught.includes(view.seat);
}

/** The move breaks a rule, but this player may try it anyway and hope that nobody notices. */
export function isCheat(view: PlayerView, fault: Fault | null): boolean {
  return fault !== null && WRONG_CARD.has(fault) && mayCheat(view);
}

/** Whether a move on the table broke the rules, judged by what lay there at the time. */
export function isWrongPlay(plays: readonly Play[], index: number, trump: Suit): boolean {
  const play = plays[index];
  if (!play) return false;
  const earlier = plays.slice(0, index);
  if (play.type !== 'beat') {
    return index === 0 ? !haveOneRank(play.cards) : !fitsTable(earlier, play.cards);
  }
  const [card] = play.cards;
  const target = earlier.flatMap(({ cards }) => cards).find(({ id }) => id === play.target);
  return !card || !target || !beats(card, target, trump);
}

/** The index of the move that put a card on the table, or -1. */
export function playWith(plays: readonly Play[], card: number): number {
  return plays.findIndex(({ cards }) => cards.some(({ id }) => id === card));
}

function fitsTable(plays: readonly Play[], cards: readonly Card[]): boolean {
  const ranks = new Set(plays.flatMap((play) => play.cards.map(({ rank }) => rank)));
  return cards.every(({ rank }) => ranks.has(rank));
}

function haveOneRank(cards: readonly Card[]): boolean {
  return new Set(cards.map(({ rank }) => rank)).size === 1;
}

/** Null if a card is missing or named twice. */
function cardsInHand({ hand }: PlayerView, ids: readonly number[]): Card[] | null {
  const cards = [...new Set(ids)].flatMap((id) => hand.find((card) => card.id === id) ?? []);
  return cards.length === ids.length ? cards : null;
}
