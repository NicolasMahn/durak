import { beats, strengthOf, RANKS, type Card } from './cards';
import type { Random } from './engine';
import {
  dueSeats,
  faultOf,
  isWrongPlay,
  mayCheat,
  openCards,
  roomForCards,
  seatAfter,
} from './rules';
import type { Action, PlayerView } from './types';

export interface Temper {
  /** Bots that sit in for a person never cheat, so nobody comes back to a bad reputation. */
  isHonest: boolean;
}

/** How often, out of 100, a bot sees what somebody else did. */
const NOTICES = { wrongCard: 45, trick: 30 };
const TRICK_CHANCE = 0.08;
const WRONG_THROW_CHANCE = 0.08;
const WRONG_BEAT_CHANCE = 0.35;
/** Above this, a bot keeps a card for itself while there are still cards to draw. */
const WORTH_KEEPING = RANKS.indexOf('Q');

/** What a bot does now, or null when it has nothing to do. It knows only what its player sees. */
export function chooseAction(
  view: PlayerView,
  random: Random,
  { isHonest }: Temper = { isHonest: false },
): Action | null {
  const { bout, seat } = view;
  if (!bout) return null;
  const accusation = accuse(view);
  if (accusation) return accusation;
  if (!dueSeats(view).includes(seat)) return null;

  const isSly = !isHonest && mayCheat(view);
  const trick = isSly && random() < TRICK_CHANCE ? secretTrick(view, random) : null;
  if (trick) return trick;
  if (bout.plays.length === 0) return openAttack(view);
  if (seat === bout.defender) return bout.isTaking ? pass(view) : defend(view, random, isSly);
  return throwIn(view, random, isSly) ?? pass(view);
}

/** The simplest move that lets the game go on, for a player whose time is up. */
export function hurriedAction(view: PlayerView): Action | null {
  const { bout, seat } = view;
  if (!bout || !dueSeats(view).includes(seat)) return null;
  if (bout.plays.length === 0) return openAttack(view);
  return seat === bout.defender && !bout.isTaking ? { type: 'take' } : pass(view);
}

function pass(view: PlayerView): Action {
  return { type: 'done', seen: view.bout?.plays.length ?? 0 };
}

/** Any trump is worth more than any other card. */
function worth(card: Card, view: PlayerView): number {
  return strengthOf(card) + (card.suit === view.trump.suit ? RANKS.length : 0);
}

function cheapestFirst(cards: readonly Card[], view: PlayerView): Card[] {
  return cards.toSorted((a, b) => worth(a, view) - worth(b, view));
}

const idsOf = (cards: readonly Card[]) => cards.map(({ id }) => id);

function openAttack(view: PlayerView): Action {
  const hand = cheapestFirst(view.hand, view);
  const groups = hand.map((card) => {
    const isTrump = card.suit === view.trump.suit;
    const alike = hand.filter(
      ({ rank, suit }) => rank === card.rank && (isTrump || suit !== view.trump.suit),
    );
    return alike.slice(0, Math.max(1, roomForCards(view)));
  });
  // Several cards at once are harder to beat, so a pair is worth playing before a lower single.
  const price = ([card, ...more]: Card[]) => (card ? worth(card, view) : 0) - 2 * more.length;
  const [best = []] = groups.toSorted((a, b) => price(a) - price(b));
  return { type: 'attack', cards: idsOf(best) };
}

function defend(view: PlayerView, random: Random, isSly: boolean): Action {
  const { bout, hand, stock, trump } = view;
  const open = openCards(bout?.plays ?? []);
  const [first] = open;
  if (!first) return { type: 'take' };

  const passOn = cheapestFirst(hand, view).find(
    ({ id, suit }) =>
      suit !== trump.suit && faultOf(view, { type: 'transfer', cards: [id] }) === null,
  );
  if (passOn) return { type: 'transfer', cards: [passOn.id] };

  const plan = planDefence(view, open);
  if (plan) {
    const dearest = Math.max(...plan.map((card) => worth(card, view)));
    const isTooDear = stock > 4 && dearest >= RANKS.length + WORTH_KEEPING;
    const card = plan[0];
    if (card && !(isTooDear && random() < 0.6)) {
      return { type: 'beat', card: card.id, target: first.id };
    }
  } else if (isSly && random() < WRONG_BEAT_CHANCE) {
    const [worst] = cheapestFirst(hand, view);
    if (worst) return { type: 'beat', card: worst.id, target: first.id };
  }
  return { type: 'take' };
}

/** One card for each open one, or null if they cannot all be beaten. */
function planDefence(view: PlayerView, open: readonly Card[]): Card[] | null {
  const free = cheapestFirst(view.hand, view);
  const plan = new Map<Card, Card>();
  // The hardest card picks first, so an easy one does not use up what it needs.
  for (const target of cheapestFirst(open, view).toReversed()) {
    const index = free.findIndex((card) => beats(card, target, view.trump.suit));
    const [card] = index < 0 ? [] : free.splice(index, 1);
    if (!card) return null;
    plan.set(target, card);
  }
  return open.flatMap((target) => plan.get(target) ?? []);
}

function throwIn(view: PlayerView, random: Random, isSly: boolean): Action | null {
  const { bout, hand, stock, trump } = view;
  const cards = cheapestFirst(hand, view);
  const isSpare = (card: Card) =>
    card.suit === trump.suit
      ? stock === 0 && hand.length <= 2
      : stock === 0 || strengthOf(card) < WORTH_KEEPING - (bout?.isTaking ? 2 : 0);
  const fitting = cards.filter(
    (card) => isSpare(card) && faultOf(view, { type: 'attack', cards: [card.id] }) === null,
  );
  const chosen = fitting.slice(0, roomForCards(view));
  if (chosen.length > 0) return { type: 'attack', cards: idsOf(chosen) };

  const [worst] = cards;
  const canThrowWrongly =
    worst && faultOf(view, { type: 'attack', cards: [worst.id] }) === 'rankNotOnTable';
  return isSly && canThrowWrongly && random() < WRONG_THROW_CHANCE
    ? { type: 'attack', cards: [worst.id] }
    : null;
}

function secretTrick(view: PlayerView, random: Random): Action | null {
  const cards = cheapestFirst(view.hand, view);
  const [worst] = cards;
  const lowTrump = cards.find(
    (card) => card.suit === view.trump.suit && strengthOf(card) < strengthOf(view.trump),
  );
  const next = seatAfter(view, view.seat);
  const ideas: (Action | undefined | null | false)[] = [
    lowTrump && { type: 'swapTrump', card: lowTrump.id },
    worst && { type: 'hide', card: worst.id },
    worst && next !== null && { type: 'slip', card: worst.id, to: next },
  ];
  const possible = ideas.flatMap((idea) => (idea && faultOf(view, idea) === null ? [idea] : []));
  return possible[Math.floor(random() * possible.length)] ?? null;
}

function accuse(view: PlayerView): Action | null {
  const { bout, seat, trump, glimpses } = view;
  if (!bout || view.options.cheating === 'fair' || !bout.players.includes(seat)) return null;
  const wrong = bout.plays.find(
    (play, index) =>
      play.seat !== seat &&
      isWrongPlay(bout.plays, index, trump.suit) &&
      notices(view, `${bout.number}/${play.cards[0]?.id}`, NOTICES.wrongCard),
  );
  if (wrong) return { type: 'accuse', seat: wrong.seat, card: wrong.cards[0]?.id ?? null };
  const trick = glimpses.find(
    (glimpse) =>
      glimpse.seat !== seat &&
      bout.players.includes(glimpse.seat) &&
      notices(view, `${glimpse.id}`, NOTICES.trick),
  );
  return trick ? { type: 'accuse', seat: trick.seat, card: null } : null;
}

/** Decided once per cheat instead of every time the bot looks, or it would notice in the end. */
function notices({ seat, round }: PlayerView, cheat: string, chance: number): boolean {
  let hash = 0x811c9dc5;
  for (const character of `${round}/${seat}/${cheat}`) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193);
  }
  hash = Math.imul(hash ^ (hash >>> 15), 0x85ebca6b);
  return ((hash ^ (hash >>> 13)) >>> 0) % 100 < chance;
}
