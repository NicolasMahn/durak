import type { PlayerView, TableEvent } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { CardBack, CardChips, CardFace } from './CardFace';
import styles from './Piles.module.css';
import { cardName, nameOf, suitName } from './presentation';
import { SuitIcon } from './SuitIcon';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
}

const EVENTS_SHOWN = 3;

/** The stock on its trump, what just happened, and the cards that are out of the game. */
export function Piles({ view, seats }: Props) {
  const { stock, trump, discard, events } = view;
  return (
    <div className={styles.piles}>
      <div
        className={styles.stock}
        role="img"
        aria-label={
          stock > 0
            ? `Noch ${stock} Karten, Trumpf ist ${cardName(trump)}`
            : `Trumpf ist ${suitName(trump.suit)}`
        }
      >
        {stock > 0 ? (
          <>
            <span className={styles.trump} data-place="trump">
              <CardFace card={trump} />
            </span>
            <span className={styles.top} data-place="stock">
              {stock > 1 && <CardBack />}
            </span>
            <span className={styles.count}>{stock}</span>
          </>
        ) : (
          <span className={styles.suit} data-place="stock">
            <SuitIcon suit={trump.suit} />
          </span>
        )}
      </div>

      <ol className={styles.events} aria-live="polite">
        {events.slice(-EVENTS_SHOWN).map((event, index, shown) => (
          <li key={event.id} data-latest={index === shown.length - 1}>
            <EventText event={event} me={view.seat} seats={seats} />
          </li>
        ))}
      </ol>

      <div
        className={styles.discard}
        role="img"
        aria-label={`${discard} Karten sind aus dem Spiel`}
        data-place="discard"
      >
        {discard > 0 && (
          <>
            <CardBack />
            <span className={styles.count}>{discard}</span>
          </>
        )}
      </div>
    </div>
  );
}

// eslint-disable-next-line complexity
function EventText({
  event,
  me,
  seats,
}: {
  event: TableEvent;
  me: number;
  seats: readonly (SeatView | null)[];
}) {
  const isMe = event.seat === me;
  const who = isMe ? 'Du' : nameOf(seats, event.seat);
  const cards = 'cards' in event ? <CardChips cards={event.cards} /> : null;
  switch (event.type) {
    case 'attack':
      return (
        <>
          {who} {isMe ? 'greifst' : 'greift'} an: {cards}
        </>
      );
    case 'throwIn':
      return (
        <>
          {who} {isMe ? 'wirfst' : 'wirft'} {cards} rein
        </>
      );
    case 'transfer':
      return (
        <>
          {who} {isMe ? 'schiebst' : 'schiebt'} mit {cards}
        </>
      );
    case 'beat':
      return (
        <>
          {who} {isMe ? 'schlägst' : 'schlägt'} mit {cards}
        </>
      );
    case 'gaveUp':
      return `${who} ${isMe ? 'nimmst' : 'nimmt'} die Karten`;
    case 'took':
      return `${who} ${isMe ? 'hast' : 'hat'} ${event.count} Karten genommen`;
    case 'defended':
      return `${who} ${isMe ? 'hast' : 'hat'} alles geschlagen`;
    case 'finished':
      return `${who} ${isMe ? 'bist' : 'ist'} raus`;
    case 'caught':
      return `${event.by === me ? 'Du hast' : `${nameOf(seats, event.by)} hat`} ${isMe ? 'dich' : who} erwischt`;
    case 'accusedWrongly':
      return `${event.by === me ? 'Du hast' : `${nameOf(seats, event.by)} hat`} sich geirrt`.replace(
        'Du hast sich',
        'Du hast dich',
      );
  }
}
