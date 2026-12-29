import { Bot, Check, Shield, Swords, VenetianMask, WifiOff } from 'lucide-react';
import type { CSSProperties } from 'react';
import { seatsFrom, type Seat } from '../../game/options';
import { dueSeats } from '../../game/rules';
import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import type { ShownReaction } from '../connection';
import { CardBack } from './CardFace';
import { FoolsCap } from './FoolsCap';
import { roleOf, roleTone } from './presentation';
import { LatestReaction } from './Reactions';
import styles from './Seats.module.css';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
  reactions: readonly ShownReaction[];
  suspect: Seat | null;
  /** What a tap on a player does, or null when it does nothing. */
  onSeat: (seat: Seat) => (() => void) | null;
}

/** The other players in playing order, starting with whoever comes after you. */
export function Seats({ view, seats, reactions, suspect, onSeat }: Props) {
  const { options, seat: me, bout, handSizes, finished, caught, results } = view;
  const [, ...others] = seatsFrom(options.players, me);
  const due = dueSeats(view);
  const isCrowded = others.length > 4;
  const lastDurak = results.at(bout ? -1 : -2)?.durak ?? null;
  return (
    <ul
      className={styles.seats}
      data-crowded={isCrowded}
      style={{ '--others': others.length } as CSSProperties}
    >
      {others.map((seat) => {
        const occupant = seats[seat];
        if (!occupant) return null;
        const role = roleOf(bout, seat);
        const isAway = !occupant.connected && !occupant.standIn;
        const isOut = finished.includes(seat);
        const onTap = onSeat(seat);
        return (
          <li key={seat} style={roleTone(role)}>
            <button
              type="button"
              className={styles.seat}
              disabled={!onTap}
              onClick={onTap ?? undefined}
              aria-label={onTap ? `${occupant.name} beschuldigen` : occupant.name}
              data-active={due.includes(seat)}
              data-away={isAway || isOut}
              data-suspect={seat === suspect}
            >
              <span className={styles.held} data-place={`seat-${seat}`}>
                {isOut ? (
                  <span className={styles.out}>raus</span>
                ) : (
                  <HeldCards
                    count={handSizes[seat] ?? 0}
                    widest={isCrowded ? WIDEST_ANGLE_OF_FIVE : WIDEST_ANGLE}
                  />
                )}
                {seat === lastDurak && (
                  <span className={styles.cap}>
                    <FoolsCap size={20} label="Durak der letzten Runde" />
                  </span>
                )}
              </span>
              <span className={styles.name}>
                {role === 'attacker' && <Swords size={14} aria-label="greift an" />}
                {role === 'defender' && <Shield size={14} aria-label="verteidigt sich" />}
                {isAway ? (
                  <WifiOff size={14} aria-label="nicht verbunden" />
                ) : (
                  role === 'other' &&
                  (occupant.kind === 'bot' || occupant.standIn) && (
                    <Bot size={14} className={styles.bot} aria-label="Bot" />
                  )
                )}
                <span>{occupant.name}</span>
                {caught.includes(seat) && (
                  <VenetianMask size={14} aria-label="muss ehrlich spielen" />
                )}
                {bout?.done.includes(seat) && (
                  <Check size={14} strokeWidth={3} aria-label="fertig" />
                )}
              </span>
            </button>
            <span className={styles.reaction} role="status">
              <LatestReaction reactions={reactions} seat={seat} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const WIDEST_ANGLE = 32;
/** Five neighbours have less room each. */
const WIDEST_ANGLE_OF_FIVE = 17;
/** Keeps two cards apart enough to be told from one. A full fan moves the cards closer together. */
const ANGLE_PER_CARD = 8;

/** A hand as the others at the table see it: one back for every card, and how many they are. */
function HeldCards({ count, widest }: { count: number; widest: number }) {
  const reach = Math.min(widest, (count - 1) * ANGLE_PER_CARD);
  return (
    <>
      {Array.from({ length: count }, (_, index) => {
        const angle = count > 1 ? reach * ((2 * index) / (count - 1) - 1) : 0;
        return (
          <span
            key={index}
            className={styles.back}
            style={{ '--angle': `${angle}deg` } as CSSProperties}
          >
            <CardBack />
          </span>
        );
      })}
      <span key={`count-${count}`} className={styles.count} aria-label={`${count} Karten`}>
        {count}
      </span>
    </>
  );
}
