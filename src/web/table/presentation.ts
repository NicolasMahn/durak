import type { CSSProperties } from 'react';
import { strengthOf, type Card, type Rank, type Suit } from '../../game/cards';
import type { Seat } from '../../game/options';
import type { Bout } from '../../game/types';
import type { SeatView } from '../../shared/protocol';

export type Role = 'attacker' | 'defender' | 'other';

export function roleOf(bout: Bout | null, seat: Seat): Role {
  if (seat === bout?.attacker) return 'attacker';
  return seat === bout?.defender ? 'defender' : 'other';
}

const ROLE_TONES: Record<Role, string> = {
  attacker: 'var(--coral)',
  defender: 'var(--sky)',
  other: 'var(--text-soft)',
};

/** Sets `--role` for everything inside the element. */
export function roleTone(role: Role): CSSProperties {
  return { '--role': ROLE_TONES[role] } as CSSProperties;
}

const SUIT_NAMES: Record<Suit, string> = {
  clubs: 'Kreuz',
  diamonds: 'Karo',
  spades: 'Pik',
  hearts: 'Herz',
};

const COURT: Partial<Record<Rank, { short: string; name: string }>> = {
  J: { short: 'B', name: 'Bube' },
  Q: { short: 'D', name: 'Dame' },
  K: { short: 'K', name: 'König' },
  A: { short: 'A', name: 'Ass' },
};

export function rankLabel(rank: Rank): string {
  return COURT[rank]?.short ?? rank;
}

export function suitName(suit: Suit): string {
  return SUIT_NAMES[suit];
}

export function cardName({ suit, rank }: Card): string {
  return `${SUIT_NAMES[suit]} ${COURT[rank]?.name ?? rank}`;
}

export function suitTone(suit: Suit): string {
  return suit === 'hearts' || suit === 'diamonds' ? 'var(--red)' : 'var(--ink)';
}

/** Equal ranks side by side, because they are played together, and trumps at the end. */
export function sortedHand(hand: readonly Card[], trump: Suit): Card[] {
  const isTrump = (card: Card) => Number(card.suit === trump);
  return hand.toSorted(
    (a, b) =>
      isTrump(a) - isTrump(b) ||
      strengthOf(a) - strengthOf(b) ||
      a.suit.localeCompare(b.suit) ||
      a.id - b.id,
  );
}

export function nameOf(seats: readonly (SeatView | null)[], seat: Seat | null): string {
  return seat === null ? '' : (seats[seat]?.name ?? '');
}

export function listNames(names: readonly string[]): string {
  return new Intl.ListFormat('de').format(names);
}
