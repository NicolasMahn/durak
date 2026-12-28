import assert from 'node:assert/strict';
import { chooseAction, hurriedAction } from '../bot';
import { DECK_SIZES } from '../cards';
import { clearTable, isSettled, play, startGame, type Random } from '../engine';
import {
  DEFAULT_OPTIONS,
  hasEnoughCards,
  PLAYER_COUNTS,
  seatsOf,
  THROWERS,
  type Cheating,
  type Seat,
  type TableOptions,
} from '../options';
import { dueSeats, faultOf, isCheat, openCards } from '../rules';
import type { BotLevel } from '../levels';
import type { Action, Game, PlayerView } from '../types';
import { viewFor } from '../view';
import { seeded } from './testing';

const ROUNDS = 3;
const MOVES_LIMIT = 4000;

/** Every kind of table that can be opened, apart from the clock, which is not part of the rules. */
function everyTable(cheating: Cheating): TableOptions[] {
  return PLAYER_COUNTS.flatMap((players) =>
    DECK_SIZES.filter((deck) => hasEnoughCards({ players, deck })).flatMap((deck) =>
      THROWERS.flatMap((throwers) =>
        [true, false].flatMap((passing) =>
          [true, false].map((draw) => {
            return { players, deck, throwers, passing, draw, cheating, clock: null };
          }),
        ),
      ),
    ),
  );
}

export interface Tally {
  rounds: number;
  draws: number;
  cheats: number;
  caught: number;
  accusedWrongly: number;
}

/** Plays rounds at every kind of table and checks the table after every single move. */
export function simulate(cheating: Cheating, choose = chooseAction): Tally {
  const tally: Tally = { rounds: 0, draws: 0, cheats: 0, caught: 0, accusedWrongly: 0 };
  for (const options of everyTable(cheating)) {
    for (let seed = 1; seed <= ROUNDS; seed++) playRound(options, seeded(seed), choose, tally);
  }
  return tally;
}

function playRound(
  options: TableOptions,
  random: Random,
  choose: typeof chooseAction,
  tally: Tally,
) {
  let game = startGame(options, random);
  for (let count = 0; game.round.bout; count++) {
    const context = () => `move ${count} of round ${tally.rounds}, ${JSON.stringify(options)}`;
    if (count === MOVES_LIMIT) assert.fail(`${context()}: the round does not end`);
    const seen = game.round.events.at(-1)?.id ?? 0;
    game = playOn(game, (view) => choose(view, random));
    const news = game.round.events.filter(({ id }) => id > seen);
    if (news.some(({ type }) => type === 'accusedWrongly')) tally.accusedWrongly += 1;
    assertSound(game, context);
  }
  const { cheats } = game.round;
  const isDraw = game.results[0]?.durak === null;
  assert.ok(options.draw || !isDraw, `a draw at a table without: ${JSON.stringify(options)}`);
  tally.rounds += 1;
  tally.draws += isDraw ? 1 : 0;
  tally.cheats += cheats.length;
  tally.caught += cheats.filter(({ caughtBy }) => caughtBy !== null).length;
}

/** Clears the table or makes the next move of whoever has one. */
export function playOn(game: Game, choose: (view: PlayerView) => Action | null): Game {
  if (isSettled(game)) return clearTable(game);
  for (const seat of seatsOf(game.options.players)) {
    const action = choose(viewFor(game, seat));
    if (action) return play(game, seat, action);
  }
  throw new Error(`Everybody waits: ${JSON.stringify(game.round.bout)}`);
}

/**
 * How often, from 0 to 1, a bot of the second level is the fool when both levels hold every other
 * seat. Each deal is played twice with the seats swapped, so luck with the cards evens out.
 */
export function winShare(level: BotLevel, other: BotLevel, players: 2 | 4, deals: number): number {
  let [won, lost] = [0, 0];
  for (let deal = 0; deal < deals; deal++) {
    for (const swap of [0, 1]) {
      const random = seeded(deal);
      const isOther = (seat: Seat) => (seat + swap) % 2 === 1;
      let game = startGame({ ...DEFAULT_OPTIONS, players }, random);
      while (game.round.bout) {
        game = playOn(game, (view) =>
          chooseAction(view, random, {
            level: isOther(view.seat) ? other : level,
            isHonest: true,
          }),
        );
      }
      const durak = game.results[0]?.durak ?? null;
      if (durak === null) continue;
      if (isOther(durak)) won += 1;
      else lost += 1;
    }
  }
  return won / (won + lost);
}

/**
 * Half of all moves are odd, as those of people are, with a simple one when the rules refuse them.
 * The bots and the table must cope with what that leaves behind.
 */
export function chooseOddly(...[view, random]: Parameters<typeof chooseAction>): Action | null {
  if (!view.bout) return null;
  const { bout, hand, seat, options } = view;
  if (random() < 0.5) return chooseAction(view, random);
  const isDue = dueSeats(view).includes(seat);
  if (!isDue && random() < 0.8) return null;
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const card = pick(hand)?.id ?? -1;
  const other = pick(seatsOf(options.players)) ?? 0;
  const attempts: Action[] = [
    { type: 'attack', cards: hand.filter(() => random() < 0.3).map(({ id }) => id) },
    { type: 'attack', cards: [card] },
    { type: 'beat', card, target: pick(openCards(bout.plays))?.id ?? -1 },
    { type: 'transfer', cards: [card] },
    { type: 'hide', card },
    { type: 'slip', card, to: other },
    { type: 'swapTrump', card },
    { type: 'peek', at: other },
  ];
  // Every wrong accusation brings a card back into play, so a round with too many of them never ends.
  if (random() < 0.02) attempts.splice(0, 9, { type: 'accuse', seat: other, card: null });
  for (let attempt = 0; attempt < 3; attempt++) {
    const action = pick(attempts);
    if (action && isAllowed(view, action)) return action;
  }
  return hurriedAction(view, random);
}

const isAllowed = (view: Parameters<typeof chooseAction>[0], action: Action) => {
  const fault = faultOf(view, action);
  return fault === null || isCheat(view, fault);
};

function assertSound({ round, options }: Game, context: () => string) {
  const isTrue = (condition: boolean, problem: string) => {
    if (!condition) assert.fail(`${context()}: ${problem}`);
  };
  const cards = [round.stock, round.discard, ...round.hands].flat();
  for (const { cards: played } of round.bout?.plays ?? []) cards.push(...played);
  isTrue(cards.length === options.deck, 'a card got lost or exists twice');
  isTrue(new Set(cards.map(({ id }) => id)).size === options.deck, 'a card exists twice');
  if (!round.bout) return;

  const { attacker, defender, plays } = round.bout;
  isTrue(attacker !== defender, 'somebody attacks themselves');
  if (plays.length === 0) {
    isTrue(!round.finished.includes(attacker), 'somebody without cards attacks');
    isTrue(!round.finished.includes(defender), 'somebody without cards defends');
  } else if (options.cheating !== 'anything') {
    const held = round.hands[defender]?.length ?? 0;
    isTrue(openCards(plays).length <= held, 'more cards than the defender can beat');
  }
}
