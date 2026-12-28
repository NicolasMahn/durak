import { beats, type Card } from '../../game/cards';
import { faultOf, isCheat, openCards, type Fault } from '../../game/rules';
import type { Action, PlayerView } from '../../game/types';

/** A move the player could make with the selected cards, or the rule that stands against it. */
export interface Option {
  action: Action;
  fault: Fault | null;
  /** It breaks a rule, and this table lets the player try. */
  isCheat: boolean;
}

export function optionFor(view: PlayerView, action: Action): Option {
  const fault = faultOf(view, action);
  const isSly = isCheat(view, fault);
  return { action, fault: isSly ? null : fault, isCheat: isSly };
}

const idsOf = (cards: readonly Card[]) => cards.map(({ id }) => id);

export function attackOption(view: PlayerView, selected: readonly Card[]): Option {
  return optionFor(view, { type: 'attack', cards: idsOf(selected) });
}

export function passOption(view: PlayerView, selected: readonly Card[]): Option {
  return optionFor(view, { type: 'transfer', cards: idsOf(selected) });
}

/** The open card that a selected one goes on: the one it beats, or any for somebody who cheats. */
function targetFor(view: PlayerView, card: Card): Card | null {
  const open = openCards(view.bout?.plays ?? []);
  return open.find((other) => beats(card, other, view.trump.suit)) ?? open[0] ?? null;
}

export function beatOption(view: PlayerView, selected: readonly Card[]): Option {
  const [card] = selected.length === 1 ? selected : [];
  const target = card ? targetFor(view, card) : null;
  if (!card) return { action: { type: 'take' }, fault: 'nothingChosen', isCheat: false };
  return optionFor(view, { type: 'beat', card: card.id, target: target?.id ?? -1 });
}

/** The move for cards that were dropped on an open card, or beside all of them. */
export function dropOption(view: PlayerView, cards: readonly Card[], onto: number | null): Option {
  if (view.seat !== view.bout?.defender) return attackOption(view, cards);
  const [card] = cards;
  const beat =
    onto !== null && card && cards.length === 1
      ? optionFor(view, { type: 'beat', card: card.id, target: onto })
      : beatOption(view, cards);
  const pass = passOption(view, cards);
  const [first, second] = onto === null ? [pass, beat] : [beat, pass];
  if (isFair(first)) return first;
  if (isFair(second)) return second;
  // Without a fair move it counts as beating, unless only passing it on can be tried.
  return beat.fault !== null && pass.fault === null ? pass : beat;
}

export function isFair({ fault, isCheat }: Option): boolean {
  return fault === null && !isCheat;
}

/** Which cards follow the rules right now, or null when the player cannot play any anyway. */
export function fittingCards(view: PlayerView, selected: readonly Card[]): Set<number> | null {
  const { bout, seat, hand } = view;
  if (!bout) return null;
  const open = openCards(bout.plays);
  if (seat === bout.defender) {
    if (open.length === 0 || bout.isTaking) return null;
    const fits = (card: Card) =>
      open.some((other) => beats(card, other, view.trump.suit)) ||
      faultOf(view, { type: 'transfer', cards: [card.id] }) === null;
    return new Set(idsOf(hand.filter(fits)));
  }
  const chosen = new Set(idsOf(selected));
  const faults = hand.map((card) =>
    chosen.has(card.id) ? null : faultOf(view, { type: 'attack', cards: [...chosen, card.id] }),
  );
  const cannotPlay = faults.every(
    (fault) => fault === 'attackerFirst' || fault === 'onlyNeighbours',
  );
  if (cannotPlay || faults.includes('youAreOut')) return null;
  return new Set(idsOf(hand.filter((_, index) => faults[index] === null)));
}
