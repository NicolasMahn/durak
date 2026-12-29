import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../../game/options';
import { REACTIONS, type Reaction } from '../../shared/protocol';
import type { ShownReaction } from '../connection';
import { ReactionArt, ReactionIcon } from './ReactionArt';
import styles from './Reactions.module.css';

interface PickerProps {
  reactions: readonly ShownReaction[];
  me: Seat;
  /** Null while there is no connection. */
  onReact: ((reaction: Reaction) => void) | null;
}

interface LatestProps {
  reactions: readonly ShownReaction[];
  seat: Seat;
}

/** A button that shows what you just sent. The choice covers the row that the button stands in. */
export function ReactionPicker({ reactions, me, onReact }: PickerProps) {
  const [isOpen, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const sent = latestOf(reactions, me)?.reaction;

  // Any other tap closes the choice and still does what it was meant for, so it never costs time.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (target instanceof Node && !picker.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Otherwise the dialog around the choice would close as well.
      event.preventDefault();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  return (
    <div ref={picker} className={styles.picker}>
      <button
        type="button"
        className={styles.toggle}
        disabled={!onReact || sent !== undefined}
        aria-label="Reagieren"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      >
        {sent ? <ReactionArt reaction={sent} /> : <ReactionIcon size={22} />}
      </button>
      {isOpen && onReact && (
        <div className={styles.choices} role="group" aria-label="Reaktionen">
          {REACTIONS.map((reaction) => (
            <button
              key={reaction}
              type="button"
              onClick={() => {
                onReact(reaction);
                setOpen(false);
              }}
            >
              <ReactionArt reaction={reaction} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What somebody just sent, if anything. */
export function LatestReaction({ reactions, seat }: LatestProps) {
  const shown = latestOf(reactions, seat);
  return shown && <ReactionArt key={shown.id} reaction={shown.reaction} />;
}

function latestOf(reactions: readonly ShownReaction[], seat: Seat): ShownReaction | undefined {
  return reactions.find((shown) => shown.seat === seat);
}
