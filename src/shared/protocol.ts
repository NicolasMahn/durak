import type { BotLevel } from '../game/levels';
import type { Seat, TableOptions } from '../game/options';
import type { Fault } from '../game/rules';
import type { Action, PlayerView } from '../game/types';

export const ROOM_CODE = /^[BCDFGHJKLMNPQRSTVWXZ]{5}$/;

/**
 * Every request gets one answer. Without it the connection is dead, and the browser sends the same
 * request again on a new one. The `id` keeps it from counting twice.
 */
export interface ClientRequest {
  id: string;
  message: ClientMessage;
}

/** A connection says `hello` first. Everything after that comes from the player it named. */
export type ClientMessage =
  { type: 'hello'; token: string } | { type: 'ping' } | ReactMessage | PlayerMessage;

export const REACTIONS = [
  'growl',
  'laugh',
  'slam',
  'sixes',
  'swamped',
  'fool',
  'facepalm',
  'respect',
] as const;
export type Reaction = (typeof REACTIONS)[number];

/** The server drops what a player sends sooner than this after their last reaction. */
export const REACTION_PAUSE_MS = 2000;

/**
 * Not a `PlayerMessage`, because a reaction only counts in its moment: the browser never sends it
 * again, and the table does not remember it.
 */
export interface ReactMessage {
  type: 'react';
  reaction: Reaction;
}

export type PlayerMessage =
  | { type: 'sit'; seat: Seat }
  | { type: 'start' }
  /**
   * What the move meant to the player: which attack it was for, whether it was to open it, and
   * whether they knew that it breaks the rules. If it arrives late, it never counts as something
   * else.
   */
  | {
      type: 'play';
      round: number;
      bout: number;
      isOpening: boolean;
      isCheat: boolean;
      action: Action;
    }
  | { type: 'ready' }
  | { type: 'standIn'; seat: Seat }
  | { type: 'botLevel'; level: BotLevel }
  | { type: 'leave' };

export type RoomFault =
  'roomFull' | 'seatTaken' | 'gameRunning' | 'gameNotRunning' | 'playerIsHere';

export type Refusal = Fault | RoomFault;

export type ServerMessage =
  | { type: 'room'; room: RoomView }
  | { type: 'answer'; id: string; refusal: Refusal | null }
  | { type: 'reaction'; seat: Seat; reaction: Reaction };

export interface SeatView {
  name: string;
  kind: 'human' | 'bot';
  /** Bots are always here. */
  connected: boolean;
  /** A bot plays for this absent human until they are back. */
  standIn: boolean;
}

export interface RoomView {
  code: string;
  options: TableOptions;
  seat: Seat;
  seats: (SeatView | null)[];
  botLevel: BotLevel;
  game: PlayerView | null;
  /** Players who want to go on after a round. */
  ready: Seat[];
  /** Time left to move, or null while nobody has to hurry. */
  msLeft: number | null;
}

/** What somebody with the link sees before they join. */
export interface RoomInvitation {
  options: TableOptions;
  names: string[];
  canJoin: boolean;
}

/** The server closes a connection with this code when the table or the player is unknown. */
export const CLOSE_UNKNOWN = 4404;
