import type { TableEvent } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { nameOf } from './presentation';
import styles from './Table.module.css';

interface Props {
  events: readonly TableEvent[];
  seats: readonly (SeatView | null)[];
  me: number;
}

/** The moment somebody is caught, or was accused for nothing. */
export function Verdict({ events, seats, me }: Props) {
  const event = events.findLast(({ type }) => type === 'caught' || type === 'accusedWrongly');
  if (event?.type !== 'caught' && event?.type !== 'accusedWrongly') return null;
  const accused = nameOf(seats, event.seat);
  const accuser = nameOf(seats, event.by);
  const text =
    event.type === 'caught'
      ? event.seat === me
        ? `Erwischt! ${accuser} hat es gemerkt.`
        : `${event.by === me ? 'Du hast' : `${accuser} hat`} ${accused} beim Schummeln erwischt!`
      : event.by === me
        ? `${accused} war ehrlich. Du ziehst eine Strafkarte.`
        : `${accuser} hat ${event.seat === me ? 'dich' : accused} zu Unrecht beschuldigt.`;
  return (
    <p key={event.id} className={styles.verdict} role="alert">
      {text}
    </p>
  );
}
