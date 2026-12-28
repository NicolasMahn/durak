import { beats, strengthOf, RANKS, type Card } from './cards';
import type { Random } from './engine';
import type { BotLevel } from './levels';
import { HAND_SIZE } from './options';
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
  level: BotLevel;
  /** Bots that sit in for a person never cheat, so nobody comes back to a bad reputation. */
  isHonest: boolean;
}

/** What sets the levels apart. They all see the same and play by the same rules. */
interface Habits {
  /** What being a trump adds to a card's rank. The more, the longer trumps are saved. */
  trumpValue: number;
  /** Takes the cards at once if it cannot beat all of them, or would need a high trump early. */
  looksAhead: boolean;
  /** While there are cards to draw, only cards below this are thrown in. */
  keepsFrom: number;
  /** How often, out of 100, it sees what somebody else did. */
  notices: { wrongCard: number; trick: number };
}

/**
 * Found by letting variants play thousands of rounds against each other. Trying every move with
 * imagined hands won hardly more often than throwing in freely, for a hundred times the work.
 */
const HABITS: Record<BotLevel, Habits> = {
  easy: {
    trumpValue: 0,
    looksAhead: false,
    keepsFrom: RANKS.indexOf('9'),
    notices: { wrongCard: 25, trick: 15 },
  },
  normal: {
    trumpValue: 3,
    looksAhead: false,
    keepsFrom: RANKS.indexOf('Q'),
    notices: { wrongCard: 45, trick: 30 },
  },
  hard: {
    trumpValue: RANKS.length,
    looksAhead: true,
    keepsFrom: Infinity,
    notices: { wrongCard: 65, trick: 45 },
  },
};

/** How often a bot opens with some other card when it will not draw a new one. */
const CHANGE_CHANCE = 0.1;
const TRICK_CHANCE = 0.08;
const WRONG_THROW_CHANCE = 0.08;
const WRONG_BEAT_CHANCE = 0.35;

/** What a bot does now, or null when it has nothing to do. It knows only what its player sees. */
export function chooseAction(
  view: PlayerView,
  random: Random,
  { level, isHonest }: Temper = { level: 'normal', isHonest: false },
): Action | null {
  const { bout, seat } = view;
  if (!bout) return null;
  const habits = HABITS[level];
  const accusation = accuse(view, habits);
  if (accusation) return accusation;
  if (!dueSeats(view).includes(seat)) return null;

  const isSly = !isHonest && mayCheat(view);
  const trick = isSly && random() < TRICK_CHANCE ? secretTrick(view, random) : null;
  if (trick) return trick;
  if (bout.plays.length === 0) return openAttack(view, habits, random);
  if (seat === bout.defender) {
    return bout.isTaking ? pass(view) : defend(view, habits, random, isSly);
  }
  return throwIn(view, habits, random, isSly) ?? pass(view);
}

/** The simplest move that lets the game go on, for a player whose time is up. */
export function hurriedAction(view: PlayerView): Action | null {
  const { bout, seat } = view;
  if (!bout || !dueSeats(view).includes(seat)) return null;
  if (bout.plays.length === 0) {
    const [smallest] = cheapestFirst(view.hand, worthTo(HABITS.normal, view));
    return smallest ? { type: 'attack', cards: [smallest.id] } : null;
  }
  return seat === bout.defender && !bout.isTaking ? { type: 'take' } : pass(view);
}

function pass(view: PlayerView): Action {
  return { type: 'done', seen: view.bout?.plays.length ?? 0 };
}

type Worth = (card: Card) => number;

function worthTo({ trumpValue }: Habits, { trump }: PlayerView): Worth {
  return (card) => strengthOf(card) + (card.suit === trump.suit ? trumpValue : 0);
}

function cheapestFirst(cards: readonly Card[], worth: Worth): Card[] {
  return cards.toSorted((a, b) => worth(a) - worth(b));
}

const idsOf = (cards: readonly Card[]) => cards.map(({ id }) => id);

function openAttack(view: PlayerView, habits: Habits, random: Random): Action {
  const worth = worthTo(habits, view);
  const hand = cheapestFirst(view.hand, worth);
  const groups = hand.map((card) => {
    const isTrump = card.suit === view.trump.suit;
    const alike = hand.filter(
      ({ rank, suit }) => rank === card.rank && (isTrump || suit !== view.trump.suit),
    );
    return alike.slice(0, Math.max(1, roomForCards(view)));
  });
  // Several cards at once are harder to beat, so a pair goes before a single card just below it.
  const price = ([card, ...more]: Card[]) => (card ? worth(card) : 0) - 1.5 * more.length;
  const [best = []] = groups.toSorted((a, b) => price(a) - price(b));
  // While nobody draws, three bots could pass the same four cards around in a circle forever.
  const drawsNothing = view.stock === 0 || hand.length > HAND_SIZE;
  const isChange = drawsNothing && random() < CHANGE_CHANCE;
  const other = isChange ? groups[Math.floor(random() * groups.length)] : undefined;
  return { type: 'attack', cards: idsOf(other ?? best) };
}

function defend(view: PlayerView, habits: Habits, random: Random, isSly: boolean): Action {
  const { bout, hand, stock, trump } = view;
  const worth = worthTo(habits, view);
  const open = openCards(bout?.plays ?? []);
  const [first] = open;
  if (!first) return { type: 'take' };

  const passOn = cheapestFirst(hand, worth).find(
    ({ id, suit }) =>
      suit !== trump.suit && faultOf(view, { type: 'transfer', cards: [id] }) === null,
  );
  if (passOn) return { type: 'transfer', cards: [passOn.id] };

  const plan = planDefence(view, habits.looksAhead ? open : [first], worth);
  if (plan) {
    const isDear = (card: Card) =>
      card.suit === trump.suit && strengthOf(card) >= RANKS.indexOf('Q');
    const isTooDear = habits.looksAhead && stock > 4 && plan.some(isDear);
    const [card] = plan;
    if (card && !isTooDear) return { type: 'beat', card: card.id, target: first.id };
  } else if (isSly && random() < WRONG_BEAT_CHANCE) {
    const [worst] = cheapestFirst(hand, worth);
    if (worst) return { type: 'beat', card: worst.id, target: first.id };
  }
  return { type: 'take' };
}

/** One card for each open one, or null if they cannot all be beaten. */
function planDefence(view: PlayerView, open: readonly Card[], worth: Worth): Card[] | null {
  const free = cheapestFirst(view.hand, worth);
  const plan = new Map<Card, Card>();
  // The hardest card picks first, so an easy one does not use up what it needs.
  for (const target of cheapestFirst(open, worth).toReversed()) {
    const index = free.findIndex((card) => beats(card, target, view.trump.suit));
    const [card] = index < 0 ? [] : free.splice(index, 1);
    if (!card) return null;
    plan.set(target, card);
  }
  return open.flatMap((target) => plan.get(target) ?? []);
}

function throwIn(view: PlayerView, habits: Habits, random: Random, isSly: boolean): Action | null {
  const { bout, hand, stock, trump } = view;
  const cards = cheapestFirst(hand, worthTo(habits, view));
  const isSpare = (card: Card) =>
    card.suit === trump.suit
      ? stock === 0 && hand.length <= 2
      : stock === 0 || strengthOf(card) < habits.keepsFrom - (bout?.isTaking ? 2 : 0);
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
  const cards = cheapestFirst(view.hand, worthTo(HABITS.normal, view));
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

function accuse(view: PlayerView, { notices: chances }: Habits): Action | null {
  const { bout, seat, trump, glimpses } = view;
  if (!bout || view.options.cheating === 'fair' || !bout.players.includes(seat)) return null;
  const wrong = bout.plays.find(
    (play, index) =>
      play.seat !== seat &&
      isWrongPlay(bout.plays, index, trump.suit) &&
      notices(view, `${bout.number}/${play.cards[0]?.id}`, chances.wrongCard),
  );
  if (wrong) return { type: 'accuse', seat: wrong.seat, card: wrong.cards[0]?.id ?? null };
  const trick = glimpses.find(
    (glimpse) =>
      glimpse.seat !== seat &&
      bout.players.includes(glimpse.seat) &&
      notices(view, `${glimpse.id}`, chances.trick),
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
