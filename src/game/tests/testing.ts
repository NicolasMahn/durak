import { createCards, type Card, type Suit } from '../cards';
import { startGame } from '../engine';
import { DEFAULT_OPTIONS, type Seat, type TableOptions } from '../options';
import type { Game } from '../types';

/** Repeatable random numbers (mulberry32), so a failing game can be played again. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const SUITS: Record<string, Suit> = { c: 'clubs', d: 'diamonds', s: 'spades', h: 'hearts' };

/** The id of a card written like `6c` or `10h`. It is the same in every game with this deck. */
export function id(code: string, deck: TableOptions['deck'] = 36): number {
  return find(createCards(deck), code).id;
}

export function ids(codes: string): number[] {
  return codes.split(' ').map((code) => id(code));
}

/**
 * The beginning of an attack, with the cards a test needs. Seat 0 attacks seat 1. The cards that
 * nobody holds are in the discard pile, or in the stock if the test wants one.
 */
export function table(setup: {
  hands: string[];
  trump?: string;
  stock?: number;
  attacker?: Seat;
  options?: Partial<TableOptions>;
}): Game {
  const { hands, trump = 'Ah', stock = 0, attacker = 0 } = setup;
  const players = hands.length as TableOptions['players'];
  const options = { ...DEFAULT_OPTIONS, ...setup.options, players };
  const game = startGame(options, seeded(1));
  const deck = createCards(options.deck);
  const take = (code: string): Card => {
    const card = find(deck, code);
    deck.splice(deck.indexOf(card), 1);
    return card;
  };

  const { round } = game;
  round.hands = hands.map((codes) => codes.split(' ').filter(Boolean).map(take));
  round.trump = find(createCards(options.deck), trump);
  round.stock = stock > 0 ? [take(trump), ...deck.splice(0, stock - 1)] : [];
  round.discard = deck;
  round.hasDefended = true;
  if (round.bout) {
    const seats = hands.map((_, offset) => (attacker + offset) % players);
    Object.assign(round.bout, { attacker, defender: seats[1], players: seats });
  }
  return game;
}

/** A hand in the short form, in a fixed order. */
export function handOf(game: Game, seat: Seat): string {
  return (game.round.hands[seat] ?? [])
    .toSorted((a, b) => a.id - b.id)
    .map(({ rank, suit }) => rank + suit.charAt(0))
    .join(' ');
}

function find(cards: readonly Card[], code: string): Card {
  const card = cards.find(
    ({ rank, suit }) => rank === code.slice(0, -1) && suit === SUITS[code.slice(-1)],
  );
  if (!card) throw new Error(`There is no ${code} left.`);
  return card;
}
