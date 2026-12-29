import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import type { ShownReaction } from '../connection';
import { FoolsCap } from './FoolsCap';
import { LatestReaction } from './Reactions';
import styles from './sheets.module.css';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
  reactions: readonly ShownReaction[];
}

/** How often everybody was the fool so far. */
export function Tally({ view, seats, reactions }: Props) {
  return (
    <ul className={styles.tally}>
      {seats.map((occupant, seat) => {
        const losses = view.results.filter(({ durak }) => durak === seat).length;
        return (
          <li key={seat} data-me={seat === view.seat}>
            <span className={styles.who}>
              {occupant?.name}
              {/* Your own shows on the button that sent it. */}
              {seat !== view.seat && (
                <span className={styles.reaction}>
                  <LatestReaction reactions={reactions} seat={seat} />
                </span>
              )}
            </span>
            <span className={styles.caps} role="img" aria-label={`${losses} mal Durak`}>
              {Array.from({ length: Math.min(losses, 5) }, (_, index) => (
                <FoolsCap key={index} size={22} />
              ))}
              {losses > 5 && losses}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
