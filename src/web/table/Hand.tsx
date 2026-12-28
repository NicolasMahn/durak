import type { CSSProperties, HTMLAttributes } from 'react';
import type { Card } from '../../game/cards';
import { CardFace } from './CardFace';
import styles from './Hand.module.css';
import { cardName } from './presentation';

interface Props {
  /** In the order to show them. */
  hand: readonly Card[];
  selected: ReadonlySet<number>;
  /** The cards that follow the rules now. Null when that does not matter. */
  fitting: ReadonlySet<number> | null;
  onToggle: (card: Card) => void;
  /** Makes a card follow the finger. */
  gripOn: (card: Card) => HTMLAttributes<HTMLElement>;
  /** The card that is being dragged, and what would happen if it were dropped now. */
  held: { card: number; drop: 'fair' | 'sly' | 'nothing' } | null;
}

/** The hand spreads out while there is room and wraps into rows when there is not. */
export function Hand({ hand, selected, fitting, onToggle, gripOn, held }: Props) {
  return (
    <div className={styles.hand} data-hand>
      <div className={styles.cards} style={{ '--count': hand.length || 1 } as CSSProperties}>
        {hand.map((card) => (
          <button
            key={card.id}
            type="button"
            className={styles.slot}
            aria-pressed={selected.has(card.id)}
            aria-label={cardName(card)}
            data-fits={fitting === null || fitting.has(card.id)}
            data-held={held?.card === card.id ? held.drop : undefined}
            {...gripOn(card)}
            onClick={() => onToggle(card)}
          >
            <span className={styles.lift}>
              <span className={styles.travel} data-card={card.id}>
                <CardFace card={card} />
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
