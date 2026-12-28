export const SUITS = ['clubs', 'diamonds', 'spades', 'hearts'] as const;
export type Suit = (typeof SUITS)[number];

/** From weakest to strongest. */
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Rank = (typeof RANKS)[number];

export const DECK_SIZES = [24, 36, 52] as const;
export type DeckSize = (typeof DECK_SIZES)[number];

export interface Card {
  readonly id: number;
  readonly rank: Rank;
  readonly suit: Suit;
}

/** A smaller deck leaves out the weakest ranks. */
export function createCards(deck: DeckSize): Card[] {
  const ranks = RANKS.slice(-deck / SUITS.length);
  return SUITS.flatMap((suit) => ranks.map((rank) => ({ suit, rank }))).map((card, id) => ({
    id,
    ...card,
  }));
}

export function strengthOf(card: Card): number {
  return RANKS.indexOf(card.rank);
}

export function beats(card: Card, other: Card, trump: Suit): boolean {
  return card.suit === other.suit ? strengthOf(card) > strengthOf(other) : card.suit === trump;
}
