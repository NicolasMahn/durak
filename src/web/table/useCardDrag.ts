import {
  useEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type PointerEvent,
  type RefObject,
} from 'react';
import type { Card } from '../../game/cards';

/** Where a card is held: over the table or not, and over which open card. */
interface Spot {
  isOnTable: boolean;
  onto: number | null;
}

export interface Held extends Spot {
  card: Card;
}

interface Grip {
  card: Card;
  /** The part of the hand that follows the finger. */
  node: HTMLElement;
  x: number;
  y: number;
  hasMoved: boolean;
}

/** A finger that taps never rests completely still. */
const TAP_TOLERANCE = 8;
/** A finger hides what it points at, so close to a card is good enough. */
const REACH = 24;

/**
 * Lets cards be dragged onto the table. `drop` plays the card and says whether it could. The card
 * stays where it was dropped while the server decides, and slides back if it was not played.
 */
export function useCardDrag(
  table: RefObject<HTMLElement | null>,
  drop: (card: Card, onto: number | null) => boolean,
  isWaiting: boolean,
): { held: Held | null; gripOn: (card: Card) => HTMLAttributes<HTMLElement> } {
  const [held, setHeld] = useState<Held | null>(null);
  const grip = useRef<Grip | null>(null);
  /** Cards on the table that the server has not decided about. Nobody can pick them up again. */
  const dropped = useRef(new Set<HTMLElement>());

  useEffect(() => {
    if (isWaiting) return;
    dropped.current.forEach(putBack);
    dropped.current.clear();
  }, [isWaiting]);

  const letGo = (isPlayed: boolean) => {
    const node = grip.current?.node;
    setHeld(null);
    // The click that ends a drag comes right after this and still has to see the grip.
    window.setTimeout(() => (grip.current = null));
    if (!node) return;
    if (isPlayed) dropped.current.add(node);
    else putBack(node);
  };

  const gripOn = (card: Card): HTMLAttributes<HTMLElement> => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const node = cardIn(event.currentTarget);
      if (!node || dropped.current.has(node) || !event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      grip.current = { card, node, x: event.clientX, y: event.clientY, hasMoved: false };
    },
    onPointerMove: ({ clientX, clientY, isPrimary }) => {
      const { current } = grip;
      if (!current || !isPrimary) return;
      const [x, y] = [clientX - current.x, clientY - current.y];
      if (!current.hasMoved && Math.hypot(x, y) < TAP_TOLERANCE) return;
      current.hasMoved = true;
      current.node.style.translate = `${x}px ${y}px`;
      const spot = spotAt(table.current, clientX, clientY);
      setHeld((before) =>
        before?.isOnTable === spot.isOnTable && before.onto === spot.onto
          ? before
          : { card, ...spot },
      );
    },
    onPointerUp: ({ clientX, clientY, isPrimary }) => {
      if (!isPrimary) return;
      const { isOnTable, onto } = spotAt(table.current, clientX, clientY);
      letGo(grip.current?.hasMoved === true && isOnTable && drop(card, onto));
    },
    onPointerCancel: ({ isPrimary }) => {
      if (isPrimary) letGo(false);
    },
    onClickCapture: (event) => {
      const node = cardIn(event.currentTarget);
      if (grip.current?.hasMoved || (node && dropped.current.has(node))) event.stopPropagation();
    },
  });

  return { held, gripOn };
}

function cardIn(element: HTMLElement): HTMLElement | null {
  return element.querySelector<HTMLElement>('[data-card]');
}

function putBack(node: HTMLElement): void {
  const from = node.style.translate;
  node.style.translate = '';
  if (!from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  node.animate({ translate: [from, '0px 0px'] }, { duration: 180, easing: 'ease-out' });
}

function spotAt(table: HTMLElement | null, x: number, y: number): Spot {
  if (!table || y > table.getBoundingClientRect().bottom) return { isOnTable: false, onto: null };
  const [nearest] = [...table.querySelectorAll<HTMLElement>('[data-open="true"]')]
    .map((element) => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom));
      return { card: Number(element.dataset.card), away };
    })
    .filter(({ away }) => away <= REACH)
    .toSorted((a, b) => a.away - b.away);
  return { isOnTable: true, onto: nearest?.card ?? null };
}
