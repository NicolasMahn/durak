import { Bot, Check, Shield, Swords, VenetianMask, WifiOff } from 'lucide-react';
import { seatsFrom, type Seat } from '../../game/options';
import { dueSeats } from '../../game/rules';
import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { FoolsCap } from './FoolsCap';
import { roleOf, roleTone } from './presentation';
import styles from './Seats.module.css';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
  suspect: Seat | null;
  /** What a tap on a player does, or null when it does nothing. */
  onSeat: (seat: Seat) => (() => void) | null;
}

/** The other players in playing order, starting with whoever comes after you. */
export function Seats({ view, seats, suspect, onSeat }: Props) {
  const { options, seat: me, bout, handSizes, finished, caught, results } = view;
  const [, ...others] = seatsFrom(options.players, me);
  const due = dueSeats(view);
  const lastDurak = results.at(bout ? -1 : -2)?.durak ?? null;
  return (
    <ul className={styles.seats}>
      {others.map((seat) => {
        const occupant = seats[seat];
        if (!occupant) return null;
        const role = roleOf(bout, seat);
        const isAway = !occupant.connected && !occupant.standIn;
        const isOut = finished.includes(seat);
        const cards = handSizes[seat] ?? 0;
        const onTap = onSeat(seat);
        return (
          <li key={seat} className={styles.seat} style={roleTone(role)}>
            <button
              type="button"
              className={styles.avatar}
              disabled={!onTap}
              onClick={onTap ?? undefined}
              aria-label={onTap ? `${occupant.name} beschuldigen` : occupant.name}
              data-active={due.includes(seat)}
              data-away={isAway || isOut}
              data-suspect={seat === suspect}
              data-place={`seat-${seat}`}
            >
              {isAway ? (
                <WifiOff size={18} aria-label="nicht verbunden" />
              ) : occupant.kind === 'bot' || occupant.standIn ? (
                <Bot size={20} aria-label="Bot" />
              ) : (
                occupant.name.slice(0, 1).toUpperCase()
              )}
              {seat === lastDurak && (
                <span className={styles.cap}>
                  <FoolsCap size={24} label="Durak der letzten Runde" />
                </span>
              )}
              {!isOut && (
                <span key={cards} className={styles.count} aria-label={`${cards} Karten`}>
                  {cards}
                </span>
              )}
            </button>
            <span className={styles.name}>
              {role === 'attacker' && <Swords size={13} aria-label="greift an" />}
              {role === 'defender' && <Shield size={13} aria-label="verteidigt sich" />}
              {caught.includes(seat) && (
                <VenetianMask size={14} aria-label="muss ehrlich spielen" />
              )}
              <span>{occupant.name}</span>
              {bout?.done.includes(seat) && <Check size={13} strokeWidth={3} aria-label="fertig" />}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
