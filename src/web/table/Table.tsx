import { BookOpen, LogOut, Menu, VenetianMask } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Card } from '../../game/cards';
import type { Seat } from '../../game/options';
import { dueSeats, openCards, playWith } from '../../game/rules';
import type { Action, PlayerView } from '../../game/types';
import type { PlayerMessage, Reaction, Refusal, RoomView } from '../../shared/protocol';
import type { ShownReaction } from '../connection';
import { BotLevelChoice } from '../ui/BotLevelChoice';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { Battlefield } from './Battlefield';
import { CardFace } from './CardFace';
import { FAULT_TEXTS } from './faults';
import { Glimpses } from './Glimpses';
import { Hand } from './Hand';
import { hintFor } from './hint';
import {
  attackOption,
  beatOption,
  dropOption,
  fittingCards,
  isFair,
  optionFor,
  passOption,
  type Option,
} from './moves';
import { Piles } from './Piles';
import { nameOf, sortedHand } from './presentation';
import { ReactionPicker } from './Reactions';
import { RoundOver } from './RoundOver';
import { Rules } from './Rules';
import { Seats } from './Seats';
import styles from './Table.module.css';
import { Tally } from './Tally';
import { Tricks } from './Tricks';
import { useCardDrag } from './useCardDrag';
import { Verdict } from './Verdict';

interface Props {
  room: RoomView;
  game: PlayerView;
  refusal: Refusal | null;
  isWaiting: boolean;
  reactions: readonly ShownReaction[];
  send: (message: PlayerMessage) => void;
  /** Null while there is no connection. */
  onReact: ((reaction: Reaction) => void) | null;
  onLeave: () => void;
}

/** Somebody the player wants to accuse, because of one card or of what they did in secret. */
interface Suspect {
  seat: Seat;
  card: number | null;
}

const NOTHING: ReadonlySet<number> = new Set();

// eslint-disable-next-line complexity
export function Table({
  room,
  game,
  refusal,
  isWaiting,
  reactions,
  send,
  onReact,
  onLeave,
}: Props) {
  const [chosen, setChosen] = useState(NOTHING);
  const [suspicion, setSuspicion] = useState<Suspect | null>(null);
  const [sheet, setSheet] = useState<'menu' | 'rules' | 'tricks' | 'leave' | null>(null);

  const { bout, seat, options } = game;
  const plays = bout?.plays ?? [];
  const isDefender = seat === bout?.defender;
  const isPlaying = bout?.players.includes(seat) === true;
  const due = dueSeats(game);
  const isDue = due.includes(seat);
  const canPassOn = isDefender && options.passing && !plays.some(({ type }) => type === 'beat');
  const selected = game.hand.filter((card) => chosen.has(card.id));
  const [single = null] = selected.length === 1 ? selected : [];

  useEffect(() => {
    document.title = isDue ? 'Du bist dran! · Durak' : 'Durak';
    // Browsers refuse to vibrate, loudly, before the first tap. Safari cannot vibrate at all.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (isDue && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(60);
  }, [isDue]);

  const act = (action: Action) => {
    if (!bout) return;
    const isOpening = action.type === 'attack' && plays.length === 0;
    const { isCheat } = optionFor(game, action);
    send({ type: 'play', round: game.round, bout: bout.number, isOpening, isCheat, action });
    setChosen(NOTHING);
    setSuspicion(null);
    setSheet(null);
  };
  const toggle = (card: Card) => {
    setSuspicion(null);
    setChosen((before) => {
      // Cards are beaten one by one, so there a second card takes the place of the first.
      const after = new Set(isDefender && !canPassOn ? [] : before);
      if (!before.has(card.id)) after.add(card.id);
      else after.delete(card.id);
      return after;
    });
  };

  const isAttacked = isDefender && !bout.isTaking && openCards(plays).length > 0;
  const beat = beatOption(game, selected);
  const pass = passOption(game, selected);
  const attack = attackOption(game, selected);
  const fitting = fittingCards(game, selected);
  const considered = isDefender ? preferred(beat, pass, canPassOn, single !== null) : attack;
  const canConsider = selected.length > 0 && (isDefender ? isAttacked : fitting !== null);

  const felt = useRef<HTMLDivElement>(null);
  /** A selected card brings the others that are selected with it. */
  const carriedWith = (card: Card) => (chosen.has(card.id) ? selected : [card]);
  const { held, gripOn } = useCardDrag(
    felt,
    (card, onto) => {
      const cards = carriedWith(card);
      const option = dropOption(game, cards, onto);
      if (option.fault === null && !isWaiting) {
        act(option.action);
        return true;
      }
      // Selected, the card gets the hint to explain what is wrong.
      setSuspicion(null);
      setChosen(new Set(cards.map(({ id }) => id)));
      return false;
    },
    isWaiting,
  );
  const drop =
    held?.isOnTable && !isWaiting ? dropOption(game, carriedWith(held.card), held.onto) : null;
  const target = targetOf(drop ?? (isAttacked && single && !held ? beat : null));

  const mayAccuse = options.cheating !== 'fair' && isPlaying;
  const suspect = suspicion && isStillThere(game, suspicion) ? suspicion : null;

  const onCard = (card: Card, isOpen: boolean) => {
    if (isAttacked && isOpen && single) {
      const option = optionFor(game, { type: 'beat', card: single.id, target: card.id });
      return option.fault === null && !isWaiting ? () => act(option.action) : null;
    }
    const owner = plays[playWith(plays, card.id)]?.seat;
    if (!mayAccuse || owner === undefined || owner === seat) return null;
    return () => setSuspicion({ seat: owner, card: card.id });
  };
  const onSeat = (other: Seat) =>
    mayAccuse && bout.players.includes(other)
      ? () => setSuspicion({ seat: other, card: null })
      : null;

  /** A button for a move: bright when it can be made, and in the colour of a trick when it cheats. */
  const moveButton = (text: string, option: Option, isMain: boolean) => {
    const isPossible = option.fault === null && !isWaiting;
    return (
      <Button
        tone={isPossible && option.isCheat ? 'sly' : isPossible && isMain ? 'primary' : 'plain'}
        disabled={!isPossible}
        onClick={() => act(option.action)}
      >
        {option.isCheat ? `Trotzdem ${text.toLowerCase()}` : text}
      </Button>
    );
  };
  const hasSelected = selected.length > 0;
  const done = moveButton(
    'Fertig',
    optionFor(game, { type: 'done', seen: plays.length }),
    !hasSelected,
  );

  const absent = room.seats.findIndex((other) => other && !other.connected && !other.standIn);
  const hasTricks =
    options.cheating === 'anything' &&
    isPlaying &&
    game.hand.length > 0 &&
    !game.caught.includes(seat);

  return (
    <main className={styles.table} data-turn={isDue}>
      <header className={styles.top}>
        <Seats
          view={game}
          seats={room.seats}
          reactions={reactions}
          suspect={suspect?.seat ?? null}
          onSeat={onSeat}
        />
        <button
          type="button"
          className={styles.menu}
          onClick={() => setSheet('menu')}
          aria-label="Spielstand und Regeln"
        >
          <Menu size={24} />
        </button>
      </header>

      <div ref={felt} className={styles.felt}>
        <Piles view={game} seats={room.seats} />
        {game.peeked && (
          <div className={styles.peeked}>
            <span>{nameOf(room.seats, game.peeked.seat)}</span>
            {sortedHand(game.peeked.hand, game.trump.suit).map((card) => (
              <CardFace key={card.id} card={card} />
            ))}
          </div>
        )}
        <Battlefield
          view={game}
          seats={room.seats}
          target={target}
          suspect={suspect?.card ?? null}
          onCard={onCard}
        />
        <Verdict events={game.events} seats={room.seats} me={seat} />
      </div>

      <section className={styles.dock} aria-label="Deine Karten">
        {room.msLeft !== null && options.clock && (
          <span
            // Turns often begin with exactly the same time left, and each needs its own countdown.
            key={[plays.length, ...due, room.msLeft].join('/')}
            className={styles.clock}
            style={
              {
                '--left': room.msLeft / (options.clock * 1000),
                animationDuration: `${room.msLeft}ms`,
              } as CSSProperties
            }
          />
        )}
        {absent >= 0 && (
          <div className={styles.absent}>
            <span>{nameOf(room.seats, absent)} ist nicht verbunden.</span>
            <button type="button" onClick={() => send({ type: 'standIn', seat: absent })}>
              Bot spielen lassen
            </button>
          </div>
        )}
        <div className={styles.status} data-tricks={hasTricks}>
          <ReactionPicker reactions={reactions} me={seat} onReact={onReact} />
          <p className={styles.hint} role="status">
            {suspect
              ? `Hat ${nameOf(room.seats, suspect.seat)} geschummelt? Wenn nicht, ziehst du eine Strafkarte.`
              : refusal && !hasSelected
                ? FAULT_TEXTS[refusal]
                : hintFor(game, room.seats, canConsider ? considered : null)}
          </p>
          {hasTricks && (
            <button
              type="button"
              className={styles.mask}
              onClick={() => setSheet('tricks')}
              aria-label="Schummeln"
            >
              <VenetianMask size={26} />
            </button>
          )}
        </div>
        <div className={styles.hand} data-place={`seat-${seat}`}>
          <Hand
            hand={sortedHand(game.hand, game.trump.suit)}
            selected={chosen}
            fitting={fitting}
            onToggle={toggle}
            gripOn={gripOn}
            held={
              held && {
                card: held.card.id,
                drop: drop?.fault !== null ? 'nothing' : drop.isCheat ? 'sly' : 'fair',
              }
            }
          />
        </div>
        <div className={styles.actions}>
          {suspect ? (
            <>
              <Button tone="sly" onClick={() => act({ type: 'accuse', ...suspect })}>
                Erwischt!
              </Button>
              <Button onClick={() => setSuspicion(null)}>Doch nicht</Button>
            </>
          ) : !isPlaying ? null : isDefender ? (
            bout.isTaking ? (
              done
            ) : (
              <>
                {moveButton('Schlagen', beat, true)}
                {canPassOn && moveButton('Schieben', pass, true)}
                {moveButton('Nehmen', optionFor(game, { type: 'take' }), !hasSelected)}
              </>
            )
          ) : (
            <>
              {moveButton(plays.length === 0 ? 'Angreifen' : 'Reinwerfen', attack, true)}
              {plays.length > 0 && done}
            </>
          )}
        </div>
      </section>

      <Glimpses view={game} seats={room.seats} />

      {sheet === 'rules' && (
        <Sheet label="Regeln" onClose={() => setSheet(null)}>
          <Rules options={options} />
        </Sheet>
      )}
      {sheet === 'menu' && (
        <Sheet label="Spielstand und Regeln" onClose={() => setSheet(null)}>
          <div className={styles.sheet}>
            <Tally view={game} seats={room.seats} reactions={reactions} />
            {room.seats.some((other) => other?.kind === 'bot') && (
              <BotLevelChoice
                level={room.botLevel}
                onChange={(level) => send({ type: 'botLevel', level })}
              />
            )}
            <Button onClick={() => setSheet('rules')}>
              <BookOpen size={18} />
              Regeln
            </Button>
            <Button onClick={() => setSheet('leave')}>
              <LogOut size={18} />
              Tisch verlassen
            </Button>
          </div>
        </Sheet>
      )}
      {sheet === 'tricks' && bout && (
        <Sheet label="Schummeln" onClose={() => setSheet(null)}>
          <Tricks view={game} seats={room.seats} card={single} onTrick={act} />
        </Sheet>
      )}
      {sheet === 'leave' && (
        <Sheet label="Tisch verlassen" onClose={() => setSheet(null)}>
          <div className={styles.sheet}>
            <p>Ein Bot spielt für dich weiter.</p>
            <Button tone="primary" onClick={onLeave}>
              Tisch verlassen
            </Button>
          </div>
        </Sheet>
      )}
      {!bout && (
        <RoundOver
          room={room}
          game={game}
          reactions={reactions}
          send={send}
          onReact={onReact}
          onLeave={onLeave}
        />
      )}
    </main>
  );
}

/** The defender's move to explain: the one that works, and beating a card before passing it on. */
function preferred(beat: Option, pass: Option, canPassOn: boolean, isSingle: boolean): Option {
  if (canPassOn && (!isSingle || (!isFair(beat) && isFair(pass)))) return pass;
  return beat;
}

/** The card on the table that a move would beat. */
function targetOf(option: Option | null): { card: number; isCheat: boolean } | null {
  if (option?.fault !== null || option.action.type !== 'beat') return null;
  return { card: option.action.target, isCheat: option.isCheat };
}

function isStillThere({ bout }: PlayerView, { seat, card }: Suspect): boolean {
  if (!bout) return false;
  return card === null ? bout.players.includes(seat) : playWith(bout.plays, card) >= 0;
}
