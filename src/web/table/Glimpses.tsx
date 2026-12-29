import { Eye, VenetianMask } from 'lucide-react';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Glimpse, PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { placeOf } from './animateCards';
import { CardBack } from './CardFace';
import styles from './Glimpses.module.css';
import { nameOf } from './presentation';

interface Props {
  view: PlayerView;
  seats: readonly (SeatView | null)[];
}

const NONE: ReadonlySet<number> = new Set();

/**
 * Shows each trick once, as somebody at the table would see it: who did what, and to whom, but not
 * with which card. Everybody gets the same chance to notice, so tricks wait for each other and for
 * a player who is looking at something else.
 */
export function Glimpses({ view, seats }: Props) {
  const [seen, setSeen] = useState(NONE);
  const isVisible = useSyncExternalStore(onVisibilityChange, () => !document.hidden);
  const glimpse = isVisible ? view.glimpses.find(({ id }) => !seen.has(id)) : undefined;
  return (
    <div role="status">
      {glimpse && (
        <Scene
          key={glimpse.id}
          glimpse={glimpse}
          label={describe(glimpse, view.seat, seats)}
          onEnd={() => setSeen((before) => new Set(before).add(glimpse.id))}
        />
      )}
    </div>
  );
}

function onVisibilityChange(listener: () => void): () => void {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/** A trail in the colour of cheating, and what moves along it. */
function Scene({ glimpse, label, onEnd }: { glimpse: Glimpse; label: string; onEnd: () => void }) {
  const scene = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPathElement>(null);
  const { type, seat } = glimpse;
  const place = placeOfTrick(glimpse);

  useLayoutEffect(() => {
    const path = pathBetween(`seat-${seat}`, place);
    trail.current?.setAttribute('d', path);
    scene.current?.style.setProperty('--path', `path("${path}")`);
  }, [seat, place]);

  return (
    <div
      ref={scene}
      className={styles.scene}
      role="img"
      aria-label={label}
      onAnimationEnd={({ target, currentTarget }) => {
        if (target === currentTarget) onEnd();
      }}
    >
      <svg className={styles.trail}>
        <path ref={trail} />
      </svg>
      <span className={styles.culprit}>
        <VenetianMask size={22} />
      </span>
      {type === 'peek' ? (
        <span className={styles.eye}>
          <Eye size={30} />
        </span>
      ) : (
        <span className={styles.card}>
          <CardBack />
        </span>
      )}
      {type === 'swapTrump' && (
        <span className={styles.card} data-returns>
          <CardBack />
        </span>
      )}
    </div>
  );
}

function placeOfTrick({ type, target }: Glimpse): string {
  switch (type) {
    case 'hide':
      return 'discard';
    case 'swapTrump':
      return 'trump';
    case 'slip':
    case 'peek':
      return `seat-${target}`;
  }
}

/** Hangs through a little, so it does not run across the numbers between two neighbours. */
function pathBetween(start: string, end: string): string {
  const [from, to] = [start, end].map((place) => {
    const { left, top, width, height } = placeOf(place)?.getBoundingClientRect() ?? new DOMRect();
    return { x: left + width / 2, y: top + height / 2 };
  }) as [DOMPoint, DOMPoint];
  const sag = Math.abs(to.x - from.x) * 0.4;
  return `M ${from.x} ${from.y} Q ${(from.x + to.x) / 2} ${(from.y + to.y) / 2 + sag} ${to.x} ${to.y}`;
}

function describe(
  { type, seat, target }: Glimpse,
  me: number,
  seats: readonly (SeatView | null)[],
): string {
  const isMe = seat === me;
  const who = isMe ? 'Du' : nameOf(seats, seat);
  const whom = target === me ? 'dir' : nameOf(seats, target);
  switch (type) {
    case 'hide':
      return `${who} lässt eine Karte verschwinden`;
    case 'slip':
      return `${who} ${isMe ? 'schiebst' : 'schiebt'} ${whom} eine Karte unter`;
    case 'swapTrump':
      return `${who} ${isMe ? 'tauschst' : 'tauscht'} den Trumpf`;
    case 'peek':
      return `${who} ${isMe ? 'schaust' : 'schaut'} ${whom} in die Karten`;
  }
}
