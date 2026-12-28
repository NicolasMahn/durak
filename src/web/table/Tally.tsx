import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { FoolsCap } from './FoolsCap';
import styles from './sheets.module.css';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
}

/** How often everybody was the fool so far. */
export function Tally({ view, seats }: Props) {
  return (
    <ul className={styles.tally}>
      {seats.map((occupant, seat) => {
        const losses = view.results.filter(({ durak }) => durak === seat).length;
        return (
          <li key={seat} data-me={seat === view.seat}>
            <span>{occupant?.name}</span>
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
