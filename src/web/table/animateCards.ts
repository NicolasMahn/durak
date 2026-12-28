import { flushSync } from 'react-dom';
import { playWith } from '../../game/rules';
import type { Glimpse, PlayerView } from '../../game/types';
import type { Present } from '../connection';
import faces from './CardFace.module.css';

const DURATION_MS = 300;
const STAGGER_MS = 25;
const MAX_ANIMATED = 14;
/** Long enough to see if you look, short enough to miss if you do not. */
const TRICK_MS = 650;
const EASING = 'cubic-bezier(0.2, 0.8, 0.3, 1)';

/**
 * Lets cards travel to where they went. It measures them before the update, lets React redraw, and
 * plays each moved card from its old place to its new one.
 *
 * Elements take part through `data-card` (a card's id) and `data-place` (`stock`, `trump`,
 * `discard`, `seat-2`), which is where cards come from and go to that are not visible themselves.
 */
export const animateCards: Present = (before, after, update) => {
  const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!before?.game || !after.game || document.hidden || isStill) {
    update();
    return;
  }
  const cards = measure('data-card');
  const places = measure('data-place');
  const copies = copiesOfTableCards();
  flushSync(update);

  const seen = new Set(before.game.glimpses.map(({ id }) => id));
  const tricks = after.game.glimpses.filter(({ id }) => !seen.has(id));
  const giver = tricks.find(({ type, target }) => type === 'slip' && target === after.seat);
  moveCards(cards, places, giver ? `seat-${giver.seat}` : 'stock');
  clearCards(copies, before.game, after.game);
  tricks.forEach(showTrick);
};

function moveCards(cards: Map<string, DOMRect>, places: Map<string, DOMRect>, origin: string) {
  let moved = 0;
  for (const element of document.querySelectorAll<HTMLElement>('[data-card]')) {
    const { card = '', from: place = origin } = element.dataset;
    const from = cards.get(card) ?? places.get(place);
    const to = element.getBoundingClientRect();
    if (!from || to.width === 0 || moved >= MAX_ANIMATED) continue;
    const x = from.left + from.width / 2 - (to.left + to.width / 2);
    const y = from.top + from.height / 2 - (to.top + to.height / 2);
    // A fanned hand is as tall as a card but much wider, so only the height tells the size.
    const scale = from.height / to.height;
    // Cards that only shift a little inside the hand need no journey.
    const isInHand = element.closest('[data-hand]') !== null;
    if (Math.hypot(x, y) < (isInHand ? to.width : 1)) continue;
    element.animate(
      [
        { transform: `translate(${x}px, ${y}px) scale(${scale})`, zIndex: 5 },
        { transform: 'none', zIndex: 5 },
      ],
      {
        duration: DURATION_MS,
        delay: STAGGER_MS * moved++,
        easing: EASING,
        fill: 'backwards',
      },
    );
  }
}

interface Copy {
  node: HTMLElement;
  from: DOMRect;
}

function copiesOfTableCards(): Map<number, Copy> {
  const elements = document.querySelectorAll<HTMLElement>('[data-table] [data-card]');
  return new Map(
    [...elements].map((element) => {
      const node = element.firstElementChild?.cloneNode(true) as HTMLElement;
      node.style.setProperty('--card', `${element.offsetWidth}px`);
      return [Number(element.dataset.card), { node, from: element.getBoundingClientRect() }];
    }),
  );
}

/** Shows where the cards that left the table went. */
function clearCards(copies: Map<number, Copy>, before: PlayerView, after: PlayerView) {
  const { bout } = before;
  if (!bout) return;
  const isOver = after.bout?.number !== bout.number;
  for (const [card, copy] of copies) {
    if (document.querySelector(`[data-card="${card}"]`)) continue;
    const owner = isOver ? bout.defender : bout.plays[playWith(bout.plays, card)]?.seat;
    const place = isOver && !bout.isTaking ? 'discard' : `seat-${owner}`;
    fly(copy, place, DURATION_MS);
  }
}

function showTrick({ type, seat, target }: Glimpse) {
  const from = placeOf(`seat-${seat}`);
  if (!from) return;
  if (type === 'peek') {
    leanOver(from, `seat-${target}`);
    return;
  }
  const node = document.createElement('span');
  node.className = faces.back ?? '';
  node.style.setProperty('--card', '30px');
  const rect = from.getBoundingClientRect();
  const start = new DOMRect(rect.left + rect.width / 2 - 15, rect.top + 4, 30, 43);
  const places = { hide: 'discard', swapTrump: 'trump', slip: `seat-${target}` };
  fly({ node, from: start }, places[type], TRICK_MS);
}

function fly({ node, from }: Copy, place: string, duration: number) {
  const to = placeOf(place)?.getBoundingClientRect();
  if (!to) return;
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  Object.assign(node.style, {
    position: 'fixed',
    left: `${from.left}px`,
    top: `${from.top}px`,
    zIndex: '8',
    pointerEvents: 'none',
  });
  document.body.append(node);
  node
    .animate(
      [
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.75 },
        { transform: `translate(${x}px, ${y}px) scale(0.55)`, opacity: 0 },
      ],
      { duration, easing: 'ease-in-out', fill: 'forwards' },
    )
    .addEventListener('finish', () => node.remove());
}

/** The curious player leans towards the cards they look at. */
function leanOver(element: HTMLElement, place: string) {
  const from = element.getBoundingClientRect();
  const to = placeOf(place)?.getBoundingClientRect();
  if (!to) return;
  const x = to.left + to.width / 2 - (from.left + from.width / 2);
  const y = to.top + to.height / 2 - (from.top + from.height / 2);
  const reach = 30 / Math.max(Math.hypot(x, y), 1);
  const lean = `translate(${x * reach}px, ${y * reach}px)`;
  element.animate(
    [{ transform: 'none' }, { transform: lean }, { transform: lean }, { transform: 'none' }],
    {
      duration: TRICK_MS * 2,
      easing: 'ease-in-out',
    },
  );
}

function placeOf(place: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-place="${place}"]`);
}

function measure(attribute: 'data-card' | 'data-place'): Map<string, DOMRect> {
  const elements = document.querySelectorAll<HTMLElement>(`[${attribute}]`);
  return new Map(
    [...elements].map((element) => [
      element.getAttribute(attribute) ?? '',
      element.getBoundingClientRect(),
    ]),
  );
}
