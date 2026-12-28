import type { Card } from '../../game/cards';
import type { Seat } from '../../game/options';
import type { Action, PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { Button } from '../ui/Button';
import { CardChip } from './CardFace';
import { FAULT_TEXTS } from './faults';
import { optionFor } from './moves';
import { nameOf } from './presentation';
import styles from './sheets.module.css';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
  /** The one card the player selected. */
  card: Card | null;
  onTrick: (action: Action) => void;
}

/** What can be done under the table. */
export function Tricks({ view, seats, card, onTrick }: Props) {
  const others = (view.bout?.players ?? []).filter(
    (seat) => seat !== view.seat && (view.handSizes[seat] ?? 0) > 0,
  );
  const button = (text: string, action: Action, seat?: Seat) => {
    const isPossible = optionFor(view, action).fault === null;
    return (
      <Button key={seat ?? text} disabled={!isPossible} onClick={() => onTrick(action)}>
        {text}
      </Button>
    );
  };
  // Every trick has the same obstacle when the player may not cheat at all right now. That nobody
  // else has cards is not one, because some tricks need nobody else.
  const { fault } = optionFor(view, { type: 'peek', at: others[0] ?? -1 });
  if (fault && fault !== 'notAPlayer') return <p className={styles.lead}>{FAULT_TEXTS[fault]}</p>;

  return (
    <div className={styles.tricks}>
      {card ? (
        <>
          <p className={styles.lead}>
            Was soll mit <CardChip card={card} /> passieren?
          </p>
          {button('Unauffällig verschwinden lassen', { type: 'hide', card: card.id })}
          {card.suit === view.trump.suit && view.stock > 0 && (
            <Button
              disabled={optionFor(view, { type: 'swapTrump', card: card.id }).fault !== null}
              onClick={() => onTrick({ type: 'swapTrump', card: card.id })}
            >
              Gegen den Trumpf <CardChip card={view.trump} /> tauschen
            </Button>
          )}
          {others.length > 0 && <p>Oder jemandem unterschieben:</p>}
          <div className={styles.names}>
            {others.map((seat) =>
              button(nameOf(seats, seat), { type: 'slip', card: card.id, to: seat }, seat),
            )}
          </div>
        </>
      ) : (
        <p className={styles.lead}>
          Wähle vorher eine Karte aus, um sie verschwinden zu lassen, zu tauschen oder jemandem
          unterzuschieben.
        </p>
      )}
      {others.length > 0 && <p>In die Karten schauen bei:</p>}
      <div className={styles.names}>
        {others.map((seat) => button(nameOf(seats, seat), { type: 'peek', at: seat }, seat))}
      </div>
    </div>
  );
}
