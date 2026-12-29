import { z } from 'zod';
import { DECK_SIZES } from '../game/cards';
import { BOT_LEVELS } from '../game/levels';
import {
  CHEATING,
  CLOCKS,
  hasEnoughCards,
  PLAYER_COUNTS,
  THROWERS,
  type TableOptions,
} from '../game/options';
import type { Action } from '../game/types';
import { REACTIONS, type ClientRequest } from '../shared/protocol';

export const nameSchema = z.string().trim().min(1).max(16);
/** The browser makes it up, so it can ask for the same seat again if the answer got lost. */
export const tokenSchema = z.uuid();

export const optionsSchema = z
  .object({
    players: z.literal(PLAYER_COUNTS),
    deck: z.literal(DECK_SIZES),
    passing: z.boolean(),
    throwers: z.enum(THROWERS),
    cheating: z.enum(CHEATING),
    draw: z.boolean(),
    clock: z.literal(CLOCKS),
  })
  .refine(hasEnoughCards) satisfies z.ZodType<TableOptions>;

const seat = z.number().int().min(0).max(5);
const card = z.number().int().nonnegative();
const cards = z.array(card).max(6);

const actionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('attack'), cards }),
  z.object({ type: z.literal('beat'), card, target: card }),
  z.object({ type: z.literal('transfer'), cards }),
  z.object({ type: z.literal('take') }),
  z.object({ type: z.literal('done'), seen: z.number().int().nonnegative() }),
  z.object({ type: z.literal('accuse'), seat, card: card.nullable() }),
  z.object({ type: z.literal('hide'), card }),
  z.object({ type: z.literal('slip'), card, to: seat }),
  z.object({ type: z.literal('swapTrump'), card }),
  z.object({ type: z.literal('peek'), at: seat }),
]) satisfies z.ZodType<Action>;

const messageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('hello'), token: z.string().max(64) }),
  z.object({ type: z.literal('ping') }),
  z.object({ type: z.literal('react'), reaction: z.enum(REACTIONS) }),
  z.object({ type: z.literal('sit'), seat }),
  z.object({ type: z.literal('start') }),
  z.object({
    type: z.literal('play'),
    round: z.number().int(),
    bout: z.number().int(),
    isOpening: z.boolean(),
    isCheat: z.boolean(),
    action: actionSchema,
  }),
  z.object({ type: z.literal('ready') }),
  z.object({ type: z.literal('standIn'), seat }),
  z.object({ type: z.literal('botLevel'), level: z.enum(BOT_LEVELS) }),
  z.object({ type: z.literal('leave') }),
]);

export const requestSchema = z.object({
  id: z.uuid(),
  message: messageSchema,
}) satisfies z.ZodType<ClientRequest>;
