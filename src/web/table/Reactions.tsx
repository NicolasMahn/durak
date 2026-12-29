import { SmilePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Seat } from '../../game/options';
import { REACTIONS, type Reaction } from '../../shared/protocol';
import type { ShownReaction } from '../connection';
import styles from './Reactions.module.css';

interface PickerProps {
  reactions: readonly ShownReaction[];
  me: Seat;
  /** Null while there is no connection. */
  onReact: ((reaction: Reaction) => void) | null;
}

/** A button that shows what you just sent. The choice covers the row that the button stands in. */
export function ReactionPicker({ reactions, me, onReact }: PickerProps) {
  const [isOpen, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const isSent = reactions.some(({ seat }) => seat === me);

  // Any other tap closes the choice and still does what it was meant for, so it never costs time.
  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = ({ target }: PointerEvent) => {
      if (target instanceof Node && !picker.current?.contains(target)) setOpen(false);
    };
    const onKeyDown = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setOpen(false);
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
        disabled={!onReact || isSent}
        aria-label="Reagieren"
        aria-expanded={isOpen}
        onClick={() => setOpen(!isOpen)}
      >
        {isSent ? <ReactionBubble reactions={reactions} seat={me} /> : <SmilePlus size={24} />}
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
              {reaction}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface BubbleProps {
  reactions: readonly ShownReaction[];
  seat: Seat;
}

/** What somebody just sent, if anything. */
export function ReactionBubble({ reactions, seat }: BubbleProps) {
  const shown = reactions.find((reaction) => reaction.seat === seat);
  return (
    shown && (
      <span key={shown.id} className={styles.bubble}>
        {shown.reaction}
      </span>
    )
  );
}
