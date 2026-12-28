import type { DeckSize } from './cards';

export const PLAYER_COUNTS = [2, 3, 4, 5, 6] as const;
export type PlayerCount = (typeof PLAYER_COUNTS)[number];
export type Seat = number;

export const HAND_SIZE = 6;

/** Nobody cheats, only with cards that do not fit, or also with tricks under the table. */
export const CHEATING = ['fair', 'cards', 'anything'] as const;
export type Cheating = (typeof CHEATING)[number];

export const THROWERS = ['neighbours', 'all'] as const;
export type Throwers = (typeof THROWERS)[number];

/** Seconds to think, or null for as long as it takes. */
export const CLOCKS = [null, 30, 15] as const;
export type Clock = (typeof CLOCKS)[number];

/** What a table agreed on before the cards were dealt. */
export interface TableOptions {
  players: PlayerCount;
  deck: DeckSize;
  /** The defender may pass the attack on with a card of the same rank. */
  passing: boolean;
  throwers: Throwers;
  cheating: Cheating;
  /** Nobody is the fool when the last two run out of cards in the same attack. */
  draw: boolean;
  clock: Clock;
}

export const DEFAULT_OPTIONS: TableOptions = {
  players: 3,
  deck: 36,
  passing: true,
  throwers: 'all',
  cheating: 'fair',
  draw: true,
  clock: null,
};

/** Everybody needs a full hand. */
export function hasEnoughCards({ players, deck }: Pick<TableOptions, 'players' | 'deck'>) {
  return players * HAND_SIZE <= deck;
}

export function seatsOf(players: PlayerCount): Seat[] {
  return Array.from({ length: players }, (_, seat) => seat);
}

/** All seats in playing order, beginning with the given one. */
export function seatsFrom(players: PlayerCount, first: Seat): Seat[] {
  return seatsOf(players).map((offset) => (first + offset) % players);
}
