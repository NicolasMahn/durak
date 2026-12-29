import { randomInt } from 'node:crypto';
import { chooseAction, hurriedAction } from '../game/bot';
import { clearTable, isSettled, play, RuleError, startGame, startNextRound } from '../game/engine';
import type { BotLevel } from '../game/levels';
import { seatsOf, type Seat, type TableOptions } from '../game/options';
import { dueSeats, faultOf, isCheat } from '../game/rules';
import type { Action, Game } from '../game/types';
import { publicView, viewFor } from '../game/view';
import {
  REACTION_PAUSE_MS,
  type PlayerMessage,
  type Reaction,
  type RoomFault,
  type RoomInvitation,
  type RoomView,
  type SeatView,
  type ServerMessage,
} from '../shared/protocol';

interface Human {
  kind: 'human';
  name: string;
  token: string;
  standIn: boolean;
  /** Requests that already counted, in case one of them arrives again. */
  handled?: string[];
}

type Occupant = Human | { kind: 'bot'; name: string };

/** Everything about a table that must survive a restart. */
export interface RoomState {
  code: string;
  options: TableOptions;
  seats: (Occupant | null)[];
  botLevel: BotLevel;
  game: Game | null;
  ready: Seat[];
  updatedAt: string;
}

export class RoomError extends Error {
  constructor(readonly fault: RoomFault) {
    super(fault);
    this.name = 'RoomError';
  }
}

export type Send = (message: ServerMessage) => void;

export interface RoomPace {
  botDelayMs: number;
  awayAfterMs: number;
}

export interface RoomOptions extends RoomPace {
  onChange: (state: RoomState) => void;
  /** The last human left. */
  onEmpty: (code: string) => void;
}

type Step = 'settle' | 'finish' | 'accuse' | 'move';

/** How long each step takes, measured in the time a bot thinks. */
const STEP_LENGTH: Record<Step, number> = {
  /** Beaten cards stay long enough to be seen. */
  settle: 0.8,
  /** The result covers the table. Everybody wants to see how the round ended first. */
  finish: 2,
  /** Catching a cheater is the fun of it, so the people at the table get to be first. */
  accuse: 3,
  move: 1,
};

/** A browser repeats only its latest requests. */
const HANDLED_KEPT = 20;

const BOT_NAMES = ['Erna', 'Kurt', 'Hilde', 'Otto', 'Frieda', 'Emil', 'Lotte'];

const random = () => randomInt(2 ** 32) / 2 ** 32;

export function newRoomState(code: string, options: TableOptions): RoomState {
  return {
    code,
    options,
    seats: seatsOf(options.players).map(() => null),
    botLevel: 'normal',
    game: null,
    ready: [],
    updatedAt: new Date().toISOString(),
  };
}

/** One table: who sits there, the game they play, and the connections that watch it. */
export class Room {
  readonly #state: RoomState;
  readonly #options: RoomOptions;
  /** By token. Somebody whose connection just broke stays in here until they count as away. */
  readonly #connections = new Map<string, Set<Send>>();
  readonly #gaps = new Map<string, NodeJS.Timeout>();
  /** By token, when somebody last reacted. */
  readonly #reactedAt = new Map<string, number>();
  /** What happens on its own next. */
  #next: { step: Step; timer: NodeJS.Timeout } | null = null;
  #clock: { moment: string; people: Seat[]; endsAt: number; timer: NodeJS.Timeout } | null = null;
  #isClosed = false;

  constructor(state: RoomState, options: RoomOptions) {
    this.#state = state;
    this.#options = options;
  }

  get updatedAt(): string {
    return this.#state.updatedAt;
  }

  get isWatched(): boolean {
    return this.#connections.size > 0;
  }

  get invitation(): RoomInvitation {
    const { options, seats } = this.#state;
    return {
      options,
      names: seats.flatMap((occupant) => (occupant?.kind === 'human' ? [occupant.name] : [])),
      canJoin: this.#freeSeat() !== null,
    };
  }

  /** Seats a new human. The secret token lets them come back, and ask twice without harm. */
  join(name: string, token: string): void {
    if (this.#seatOf(token) !== null) return;
    const seat = this.#freeSeat();
    if (seat === null) throw new RoomError('roomFull');
    this.#state.seats[seat] = { kind: 'human', name, token, standIn: false };
    this.#changed();
  }

  /** Returns a function that ends the connection, or null for an unknown token. */
  connect(token: string, send: Send): (() => void) | null {
    const seat = this.#seatOf(token);
    const occupant = seat === null ? null : this.#state.seats[seat];
    if (occupant?.kind !== 'human') return null;

    occupant.standIn = false;
    const own = this.#connections.get(token) ?? new Set();
    this.#connections.set(token, own.add(send));
    this.#endGap(token);
    this.#changed();
    return () => {
      own.delete(send);
      if (own.size > 0 || this.#connections.get(token) !== own) return;
      const timer = this.#after(this.#options.awayAfterMs, () => {
        this.#endGap(token);
        this.#connections.delete(token);
        this.#continueIfReady();
        this.#changed();
      });
      this.#gaps.set(token, timer);
    };
  }

  #endGap(token: string): void {
    clearTimeout(this.#gaps.get(token));
    this.#gaps.delete(token);
  }

  hasPlayer(token: string): boolean {
    return this.#seatOf(token) !== null;
  }

  /** Carries out what a player asked for. Throws a RoomError or RuleError if it is not allowed. */
  handle(token: string, id: string, message: PlayerMessage): void {
    const seat = this.#seatOf(token);
    const occupant = seat === null ? null : this.#state.seats[seat];
    if (seat === null || occupant?.kind !== 'human') return;
    const handled = occupant.handled ?? [];
    if (handled.includes(id)) return;
    switch (message.type) {
      case 'sit':
        this.#sit(seat, message.seat);
        break;
      case 'start':
        this.#start();
        break;
      case 'play':
        if (this.#isLate(seat, message)) throw new RuleError('tooLate');
        this.#play(seat, message.action);
        break;
      case 'ready':
        // A second tap may arrive after the next round has started. It must not count for that one.
        if (!this.#awaitsNextRound() || this.#state.ready.includes(seat)) return;
        this.#state.ready.push(seat);
        this.#continueIfReady();
        break;
      case 'standIn':
        this.#standIn(message.seat);
        break;
      case 'botLevel':
        this.#state.botLevel = message.level;
        break;
      case 'leave':
        this.#leave(seat, token);
        break;
    }
    occupant.handled = [...handled, id].slice(-HANDLED_KEPT);
    this.#changed();
  }

  /**
   * Shows a reaction to everybody who is here now. It bypasses the state of the table, so it can
   * neither touch the game and its clock nor reach somebody who connects later.
   */
  react(token: string, from: Send, reaction: Reaction): void {
    const seat = this.#seatOf(token);
    // What an older connection still delivers was sent before the player came back on a new one.
    const isCurrent = [...(this.#connections.get(token) ?? [])].at(-1) === from;
    if (seat === null || !isCurrent) return;
    const now = Date.now();
    if (now - (this.#reactedAt.get(token) ?? -Infinity) < REACTION_PAUSE_MS) return;
    this.#reactedAt.set(token, now);
    for (const sends of this.#connections.values()) {
      for (const send of sends) send({ type: 'reaction', seat, reaction });
    }
  }

  /** Ends the table's activity. Connections that end later no longer change it. */
  close(): void {
    this.#isClosed = true;
    this.#stopNext();
    this.#stopClock();
    for (const token of this.#gaps.keys()) this.#endGap(token);
  }

  #sit(from: Seat, to: Seat): void {
    const { game, seats } = this.#state;
    if (game) throw new RoomError('gameRunning');
    if (seats[to] !== null) throw new RoomError('seatTaken');
    seats[to] = seats[from] ?? null;
    seats[from] = null;
  }

  #start(): void {
    const { game, options, seats } = this.#state;
    if (game) throw new RoomError('gameRunning');
    const taken = new Set(seats.map((occupant) => occupant?.name));
    const names = BOT_NAMES.filter((name) => !taken.has(name));
    this.#state.seats = seats.map(
      (occupant) => occupant ?? { kind: 'bot', name: names.shift() ?? 'Bot' },
    );
    this.#state.game = startGame(options, random);
    this.#state.ready = [];
  }

  #play(seat: Seat, action: Action): void {
    if (!this.#state.game) throw new RoomError('gameNotRunning');
    this.#state.game = play(this.#state.game, seat, action);
  }

  /** The next round starts once every human who is here wants it. */
  #continueIfReady(): void {
    const { game, ready, seats } = this.#state;
    if (!game || game.round.bout || ready.length === 0) return;
    const isMissing = seats.some(
      (occupant, seat) =>
        occupant?.kind === 'human' && this.#isConnected(occupant) && !ready.includes(seat),
    );
    if (isMissing) return;
    this.#state.game = startNextRound(game, random);
    this.#state.ready = [];
  }

  #awaitsNextRound(): boolean {
    const { game } = this.#state;
    return game !== null && game.round.bout === null;
  }

  #standIn(seat: Seat): void {
    const occupant = this.#state.seats[seat];
    if (occupant?.kind !== 'human' || this.#isConnected(occupant)) {
      throw new RoomError('playerIsHere');
    }
    occupant.standIn = true;
  }

  /** Whether the table has changed so that the move is not what the player meant any more. */
  #isLate(seat: Seat, meant: PlayerMessage & { type: 'play' }): boolean {
    const { game } = this.#state;
    const bout = game?.round.bout;
    if (!bout || game.round.number !== meant.round || bout.number !== meant.bout) return true;
    const isOpening = bout.plays.length === 0;
    if (meant.action.type === 'attack' && meant.isOpening !== isOpening) return true;
    const view = viewFor(game, seat);
    return !meant.isCheat && isCheat(view, faultOf(view, meant.action));
  }

  #leave(seat: Seat, token: string): void {
    const { game, seats } = this.#state;
    const occupant = seats[seat];
    seats[seat] = game && occupant ? { kind: 'bot', name: occupant.name } : null;
    this.#state.ready = this.#state.ready.filter((other) => other !== seat);
    this.#connections.delete(token);
    this.#reactedAt.delete(token);
    this.#continueIfReady();
  }

  /** Before the game any empty seat, afterwards the seat of a bot. */
  #freeSeat(): Seat | null {
    const { game, seats } = this.#state;
    const free = seats.findIndex((occupant) => (game ? occupant?.kind === 'bot' : !occupant));
    return free < 0 ? null : free;
  }

  #seatOf(token: string): Seat | null {
    const seat = this.#state.seats.findIndex(
      (occupant) => occupant?.kind === 'human' && occupant.token === token,
    );
    return seat < 0 ? null : seat;
  }

  #isConnected(occupant: Occupant): boolean {
    return occupant.kind === 'bot' || this.#connections.has(occupant.token);
  }

  #changed(): void {
    if (this.#isClosed) return;
    if (!this.#state.seats.some((occupant) => occupant?.kind === 'human')) {
      this.close();
      this.#options.onEmpty(this.#state.code);
      return;
    }
    this.#state.updatedAt = new Date().toISOString();
    this.#options.onChange(this.#state);
    this.#wind();
    this.#broadcast();
    this.#schedule();
  }

  #broadcast(): void {
    for (const [token, sends] of this.#connections) {
      const seat = this.#seatOf(token);
      if (seat === null) continue;
      const room = this.#viewFor(seat);
      for (const send of sends) send({ type: 'room', room });
    }
  }

  #viewFor(seat: Seat): RoomView {
    const { code, options, botLevel, game, ready, seats } = this.#state;
    return {
      code,
      options,
      seat,
      botLevel,
      ready,
      msLeft: this.#clock && Math.max(0, this.#clock.endsAt - Date.now()),
      game: game && viewFor(game, seat),
      seats: seats.map(
        (occupant): SeatView | null =>
          occupant && {
            name: occupant.name,
            kind: occupant.kind,
            connected: this.#isConnected(occupant),
            standIn: occupant.kind === 'human' && occupant.standIn,
          },
      ),
    };
  }

  /** The table moves on its own only while somebody watches, so an abandoned one costs nothing. */
  #schedule(): void {
    const step = this.isWatched ? this.#nextStep() : null;
    if (step === this.#next?.step) return;
    this.#stopNext();
    if (!step) return;
    const timer = this.#after(this.#options.botDelayMs * STEP_LENGTH[step], () => {
      this.#next = null;
      if (this.isWatched) this.#moveOn();
    });
    this.#next = { step, timer };
  }

  #nextStep(): Step | null {
    const { game } = this.#state;
    if (!game?.round.bout) return null;
    if (isSettled(game)) return clearTable(game).round.bout ? 'settle' : 'finish';
    const move = this.#nextBotMove();
    return move && (move.action.type === 'accuse' ? 'accuse' : 'move');
  }

  #moveOn(): void {
    const { game } = this.#state;
    if (!game?.round.bout) return;
    if (isSettled(game)) {
      this.#state.game = clearTable(game);
    } else {
      let move = this.#nextBotMove();
      if (move && move.action.type !== 'done') this.#play(move.seat, move.action);
      // Bots that only agree do so together, or a full table would take forever to go on.
      while (move?.action.type === 'done') {
        this.#play(move.seat, move.action);
        move = this.#nextBotMove();
      }
    }
    this.#changed();
  }

  #stopNext(): void {
    if (this.#next) clearTimeout(this.#next.timer);
    this.#next = null;
  }

  #nextBotMove(): { seat: Seat; action: Action } | null {
    const { botLevel, game, seats } = this.#state;
    if (!game) return null;
    for (const [seat, occupant] of seats.entries()) {
      const isStandIn = occupant?.kind === 'human' && occupant.standIn;
      if (occupant?.kind !== 'bot' && !isStandIn) continue;
      const action = chooseAction(viewFor(game, seat), random, {
        level: botLevel,
        isHonest: isStandIn,
      });
      if (action) return { seat, action };
    }
    return null;
  }

  /** Starts the clock again when the table changed, or when it is somebody's turn who only waited. */
  #wind(): void {
    const { game, options } = this.#state;
    const bout = game?.round.bout;
    const people = game ? this.#duePeople(game) : [];
    if (!options.clock || !bout || people.length === 0 || !this.isWatched) {
      this.#stopClock();
      return;
    }
    const moment = [game?.round.number, bout.number, bout.plays.length, bout.isTaking].join('/');
    const isNew = people.some((seat) => !this.#clock?.people.includes(seat));
    if (this.#clock?.moment === moment && !isNew) return;
    this.#stopClock();
    const ms = options.clock * 1000;
    const timer = this.#after(ms, () => {
      this.#clock = null;
      this.#hurry();
    });
    this.#clock = { moment, people, endsAt: Date.now() + ms, timer };
  }

  #hurry(): void {
    // Decided before the first move, because whoever is due after it has only just begun to think.
    const late = this.#state.game ? this.#duePeople(this.#state.game) : [];
    for (const seat of late) {
      const { game } = this.#state;
      const action = game && hurriedAction(viewFor(game, seat));
      if (action) this.#play(seat, action);
    }
    this.#changed();
  }

  #duePeople(game: Game): Seat[] {
    return dueSeats(publicView(game)).filter((seat) => {
      const occupant = this.#state.seats[seat];
      return occupant?.kind === 'human' && !occupant.standIn;
    });
  }

  #stopClock(): void {
    if (this.#clock) clearTimeout(this.#clock.timer);
    this.#clock = null;
  }

  #after(ms: number, run: () => void): NodeJS.Timeout {
    return setTimeout(() => {
      // A mistake at one table must not take the others down with it.
      try {
        run();
      } catch (error) {
        console.error(`Table ${this.#state.code} failed:`, error);
      }
    }, ms);
  }
}
