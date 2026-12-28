import type { Seat } from './options';
import type { Cheat, Game, Glimpse, PlayerView, PublicView, Round } from './types';

/** An attack has five cards until one was beaten, so nobody loses their whole hand at once. */
const MOST_CARDS = { first: 5, later: 6 };

export function publicView({ options, round, results }: Game): PublicView {
  return {
    options,
    round: round.number,
    handSizes: round.hands.map((hand) => hand.length),
    trump: round.stock[0] ?? round.trump,
    stock: round.stock.length,
    discard: round.discard.length,
    bout: round.bout,
    mostCards: round.hasDefended ? MOST_CARDS.later : MOST_CARDS.first,
    finished: round.finished,
    caught: round.caught,
    glimpses: openTricks(round).map(({ id, type, seat, target }) => ({ id, type, seat, target })),
    events: round.events,
    results,
  };
}

export function viewFor(game: Game, seat: Seat): PlayerView {
  const { round } = game;
  const own = round.cheats.filter(
    (cheat) => cheat.seat === seat && cheat.bout === round.bout?.number && isTrick(cheat),
  );
  const peek = own.find(({ type, caughtBy }) => type === 'peek' && caughtBy === null);
  const seen = peek?.target ?? null;
  return {
    ...publicView(game),
    seat,
    hand: [...(round.hands[seat] ?? [])],
    peeked: seen === null ? null : { seat: seen, hand: [...(round.hands[seen] ?? [])] },
    hasTricked: own.length > 0,
    confessions: round.bout ? [] : round.cheats,
  };
}

/** Tricks can be exposed until the end of the next attack. After that they worked. */
export function openTricks({ cheats, bout }: Round): (Cheat & { type: Glimpse['type'] })[] {
  return cheats
    .filter(isTrick)
    .filter((cheat) => bout && cheat.caughtBy === null && cheat.bout >= bout.number - 1);
}

function isTrick(cheat: Cheat): cheat is Cheat & { type: Glimpse['type'] } {
  return cheat.type !== 'wrongCard';
}
