import type { Card } from '../../game/cards';
import { pairsOf } from '../../game/rules';
import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import styles from './Battlefield.module.css';
import { CardFace } from './CardFace';
import { cardName, nameOf } from './presentation';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
  /** The open card that the selected one would go on. */
  target: number | null;
  suspect: number | null;
  /** What a tap on a card does, or null when it does nothing. */
  onCard: (card: Card, isOpen: boolean) => (() => void) | null;
}

/** The attack on the table, each card with the one that beat it. */
export function Battlefield({ view, seats, target, suspect, onCard }: Props) {
  const { bout } = view;
  if (!bout) return <div className={styles.field} />;
  return (
    <div className={styles.field} data-table>
      {pairsOf(bout.plays).map(({ attack, attacker, beat }) => (
        <div key={attack.id} className={styles.pair}>
          <TableCard
            card={attack}
            label={`${cardName(attack)} von ${nameOf(seats, attacker)}${beat ? '' : ', offen'}`}
            from={attacker}
            isTarget={attack.id === target}
            isSuspect={attack.id === suspect}
            onTap={onCard(attack, !beat)}
          />
          {beat && (
            <span className={styles.beat}>
              <TableCard
                card={beat}
                label={`${cardName(beat)} auf ${cardName(attack)}`}
                from={bout.defender}
                isSuspect={beat.id === suspect}
                onTap={onCard(beat, false)}
              />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

function TableCard({
  card,
  label,
  from,
  isTarget = false,
  isSuspect,
  onTap,
}: {
  card: Card;
  label: string;
  from: number;
  isTarget?: boolean;
  isSuspect: boolean;
  onTap: (() => void) | null;
}) {
  return (
    <button
      type="button"
      className={styles.card}
      disabled={!onTap}
      aria-label={label}
      data-target={isTarget}
      data-suspect={isSuspect}
      data-card={card.id}
      data-from={`seat-${from}`}
      onClick={onTap ?? undefined}
    >
      <CardFace card={card} />
    </button>
  );
}
