import type { Card } from './cards';
import type { Seat, TableOptions } from './options';

interface Roles {
  attacker: Seat;
  defender: Seat;
  /** The others may throw cards in once the attacker had their say. */
  attackerIsDone: boolean;
}

/** Cards somebody put on the table in one move. */
export interface Play {
  type: 'attack' | 'beat' | 'transfer';
  seat: Seat;
  cards: Card[];
  /** The card that a `beat` lies on. */
  target: number | null;
  /** The roles before this move, for when it has to be taken back. */
  before: Roles;
}

/** One attack, from its first card until the table is empty again. */
export interface Bout extends Roles {
  number: number;
  plays: Play[];
  /** The defender gave up. The others may still add cards. */
  isTaking: boolean;
  /** Who does not want to add anything. */
  done: Seat[];
  /** Everybody who still held cards when it began. */
  players: Seat[];
}

/** What a player can do under the table. */
export const TRICKS = ['hide', 'slip', 'swapTrump', 'peek'] as const;
export type Trick = (typeof TRICKS)[number];

/** A trick as the others could have noticed it. */
export interface Glimpse {
  id: number;
  type: Trick;
  seat: Seat;
  /** Who got the card or whose cards were seen. */
  target: Seat | null;
}

export interface Cheat extends Omit<Glimpse, 'type'> {
  type: Trick | 'wrongCard';
  bout: number;
  cards: Card[];
  caughtBy: Seat | null;
}

/** What everybody at the table saw happen. */
export type TableEvent = { id: number } & (
  | { type: 'attack' | 'throwIn' | 'transfer'; seat: Seat; cards: Card[] }
  | { type: 'beat'; seat: Seat; cards: Card[] }
  | { type: 'gaveUp'; seat: Seat }
  | { type: 'took'; seat: Seat; count: number }
  | { type: 'defended'; seat: Seat }
  | { type: 'finished'; seat: Seat }
  | { type: 'caught'; seat: Seat; by: Seat }
  | { type: 'accusedWrongly'; seat: Seat; by: Seat }
);

export interface RoundResult {
  /** The last one with cards, or null when nobody was left with any. */
  durak: Seat | null;
}

export interface Round {
  number: number;
  /** The card that decided the trump suit. It may have been swapped since. */
  trump: Card;
  /** Drawn from the end. The first card is the open trump. */
  stock: Card[];
  discard: Card[];
  hands: Card[][];
  /** Null once the round is over. */
  bout: Bout | null;
  /** An attack may have six cards after the first one that was beaten, and five before. */
  hasDefended: boolean;
  /** In the order they got rid of their cards. */
  finished: Seat[];
  /** They were caught, or accused somebody wrongly, and must play fair from now on. */
  caught: Seat[];
  cheats: Cheat[];
  events: TableEvent[];
}

export interface Game {
  options: TableOptions;
  round: Round;
  /** One per finished round. */
  results: RoundResult[];
}

export type Action =
  /** Opens an attack or throws cards in. */
  | { type: 'attack'; cards: number[] }
  | { type: 'beat'; card: number; target: number }
  | { type: 'transfer'; cards: number[] }
  | { type: 'take' }
  /** `seen` is how many moves the player knew of, so nobody agrees to cards they never saw. */
  | { type: 'done'; seen: number }
  /** With a card it is about that card, without one about whatever that player did. */
  | { type: 'accuse'; seat: Seat; card: number | null }
  | { type: 'hide'; card: number }
  | { type: 'slip'; card: number; to: Seat }
  | { type: 'swapTrump'; card: number }
  | { type: 'peek'; at: Seat };

/** What everybody at the table can see. */
export interface PublicView {
  options: TableOptions;
  round: number;
  handSizes: number[];
  /** The open card, or the one that lay there while there was a stock. */
  trump: Card;
  stock: number;
  discard: number;
  bout: Bout | null;
  /** How many cards an attack may have. */
  mostCards: number;
  finished: Seat[];
  caught: Seat[];
  /** Tricks that can still be noticed. */
  glimpses: Glimpse[];
  events: TableEvent[];
  results: RoundResult[];
}

/** The game as one player sees it. It is all that leaves the server, and all a bot gets to know. */
export interface PlayerView extends PublicView {
  seat: Seat;
  hand: Card[];
  /** Somebody else's cards, seen by cheating. */
  peeked: { seat: Seat; hand: Card[] } | null;
  /** The player's own trick in this attack. */
  hasTricked: boolean;
  /** Everything that happened in secret. Empty until the round is over. */
  confessions: Cheat[];
}
