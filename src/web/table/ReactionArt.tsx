import type { ReactNode } from 'react';
import type { Reaction } from '../../shared/protocol';
import { CapShape } from './FoolsCap';
import styles from './ReactionArt.module.css';

/** What somebody hears instead of seeing the picture. */
const NAMES: Record<Reaction, string> = {
  growl: 'Grrr!',
  laugh: 'Haha!',
  slam: 'Zack!',
  sixes: 'Nimm das!',
  swamped: 'Uff!',
  fool: 'Du Durak!',
  facepalm: 'Oh nein!',
  respect: 'Stark!',
};

/** The mood of a face is the colour of its card. */
const TONES: Record<Reaction, string> = {
  growl: 'var(--coral)',
  laugh: 'var(--brass)',
  slam: 'var(--coral)',
  sixes: 'var(--brass)',
  swamped: 'var(--sky)',
  fool: 'var(--paper)',
  facepalm: 'var(--sky)',
  respect: 'var(--mint)',
};

/**
 * Playing cards with a face, drawn for the 30 pixels they get over the cards of an opponent: few
 * lines, all of them thick, and an outline that sets them off from the backs behind them.
 */
const DRAWINGS: Record<Reaction, ReactNode> = {
  growl: (
    <>
      <rect className={styles.body} x="8" y="3" width="44" height="40" rx="7" />
      <path className={styles.line} style={{ strokeWidth: 4 }} d="m15 9 11 6M45 9l-11 6" />
      <circle cx="21" cy="17" r="2.6" />
      <circle cx="39" cy="17" r="2.6" />
      {/* The growl is its teeth. */}
      <rect className={styles.paper} x="11.5" y="23" width="37" height="16" rx="5" />
      <Shout x={30} y={36} size={14.5} width={31} tone="var(--ink)" isPlain>
        GRRR
      </Shout>
    </>
  ),
  laugh: (
    <>
      <g transform="rotate(-5 30 23)">
        <rect className={styles.body} x="13" y="3" width="34" height="40" rx="6" />
        <path className={styles.line} d="m20 17 4-5 4 5M33 17l4-5 4 5" />
        <path className={styles.mouth} d="M18.5 22h23c0 10-4 17-11.5 17s-11.5-7-11.5-17z" />
        <path fill="var(--coral)" d="M23.5 35c1.5-3 11.5-3 13 0-3 4-10 4-13 0z" />
      </g>
      <g transform="rotate(-14 9 9)">
        <Shout x={10.5} y={14} size={15} width={17}>
          HA
        </Shout>
      </g>
      <g transform="rotate(10 50 34)">
        <Shout x={49.5} y={42} size={15} width={17}>
          HA
        </Shout>
      </g>
    </>
  ),
  slam: (
    <>
      <g transform="rotate(-5 24 16)">
        <rect className={styles.body} x="6" y="2.5" width="34" height="36" rx="6" />
        <path className={styles.line} style={{ strokeWidth: 4 }} d="m12 8.5 8 4M34 8.5l-8 4" />
        <circle cx="16.5" cy="15" r="2.5" />
        <circle cx="29.5" cy="15" r="2.5" />
        <path className={styles.paper} d="M14 21h18c0 5-3 7-9 7s-9-2-9-7z" />
      </g>
      {/* The fist brings the card down on the word. */}
      <rect className={styles.paper} x="40" y="1.5" width="15" height="24" rx="2.5" />
      <path fill="var(--red)" d="m47.5 4.5 3.6 4.5-3.6 4.5-3.6-4.5z" />
      <rect className={styles.paper} x="37" y="15" width="21" height="14" rx="5" />
      <path className={styles.line} style={{ strokeWidth: 2 }} d="M42.5 21v4M47.5 21v4M52.5 21v4" />
      <g transform="rotate(-4 30 38)">
        <Shout x={30} y={43.5} size={20} width={54} tone="var(--brass)">
          ZACK!
        </Shout>
      </g>
    </>
  ),
  sixes: (
    <>
      <rect className={styles.body} x="14" y="2" width="32" height="38" rx="6" />
      <path className={styles.line} d="m19 9 7 2M41 9l-7 2" />
      <circle cx="23.5" cy="15" r="2.6" />
      <circle cx="36.5" cy="15" r="2.6" />
      <path className={styles.paper} d="M20 21h20c0 6-4 10-10 10s-10-4-10-10z" />
      <Six x={11} y={29} tilt={-14} tone="var(--red)" />
      <Six x={49} y={29} tilt={14} tone="var(--ink)" />
    </>
  ),
  swamped: (
    <>
      <HeldCard tilt={-62} />
      <HeldCard tilt={62} />
      <HeldCard tilt={-38} isBack />
      <HeldCard tilt={38} isBack />
      <HeldCard tilt={-14} />
      <HeldCard tilt={14} />
      <rect className={styles.body} x="14" y="16" width="32" height="28.5" rx="6" />
      <path className={styles.line} d="m19 22 6-2.5M41 22l-6-2.5" />
      <circle cx="23.5" cy="26.5" r="2.5" />
      <circle cx="36.5" cy="26.5" r="2.5" />
      <path className={styles.line} d="M21 37.5c2.5-4 4.5-4 6-1s4 3 6 0 4-3 6 1" />
    </>
  ),
  fool: (
    <>
      <rect className={styles.body} x="14" y="14" width="32" height="30.5" rx="6" />
      <circle cx="23.5" cy="26" r="2.6" />
      <path className={styles.line} d="m33 27 3.5-3 3.5 3" />
      <path className={styles.tongue} d="M27.5 34h8.5v4.5a4.2 4.2 0 0 1-8.5 0z" />
      <path className={styles.line} d="M21 32.5c5 3 13 3 18 0" />
      <g className={styles.cap} transform="translate(8.5 -3) scale(1.79 1.18)">
        <CapShape />
      </g>
    </>
  ),
  facepalm: (
    <>
      <g transform="rotate(-5 28 23)">
        <rect className={styles.body} x="11" y="3" width="34" height="40" rx="6" />
        <path className={styles.line} d="M20 38c3-4.5 12-4.5 15 0" />
      </g>
      {/* One hand over both eyes. */}
      <g transform="translate(1.5 -1) rotate(-12 30 20) scale(.92)">
        <path
          className={styles.paper}
          d="M54 12c4 3 5 9 4 15s-6 9-12 8l-7-2H17a3 3 0 0 1 0-6h-3.5a3 3 0 0 1 0-6H13a3 3 0 0 1 0-6h4a3 3 0 0 1 0-6h21c6 0 12 1 16 3z"
        />
        <path
          className={styles.line}
          style={{ strokeWidth: 2.2 }}
          d="M17 15h17M14 21h20M17 27h17"
        />
      </g>
    </>
  ),
  respect: (
    <>
      <g transform="rotate(-5 24 23)">
        <rect className={styles.body} x="6" y="3" width="34" height="40" rx="6" />
        <path className={styles.line} d="M12 13h8M26 10c3-2.5 6-1.5 7.5.5" />
        <circle cx="16.5" cy="19" r="2.6" />
        <circle cx="29.5" cy="18.5" r="2.6" />
        <path className={styles.line} d="M14 28c4 4.5 11 4 15-1.5" />
      </g>
      {/* Seen from the side, because from the front a thumb looks like the middle finger. */}
      <path
        className={styles.paper}
        d="M34 27c4-1 7-5 8-11 .5-3 6-3 6.5 1 .3 3-.5 6-1.5 8h8c4 0 4 5 1.5 5.5 2 1 1.5 5-.5 5.5 1.5 1.5.5 4.5-1.5 5 .5 2-1 3.5-3 3.5H42c-3 0-5-2-8-2z"
      />
      <path
        className={styles.line}
        style={{ strokeWidth: 1.8 }}
        d="M49.5 30.5h6M49.5 36h5.5M49 41h4.5"
      />
    </>
  ),
};

export function ReactionArt({ reaction }: { reaction: Reaction }) {
  return (
    <svg
      viewBox="0 0 60 46"
      className={styles.art}
      style={{ color: TONES[reaction] }}
      role="img"
      aria-label={NAMES[reaction]}
    >
      {DRAWINGS[reaction]}
    </svg>
  );
}

/** Stands for all of them as long as nobody has chosen one. */
export function ReactionIcon({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <rect x="4" y="2" width="16" height="20" rx="3" transform="rotate(-6 12 12)" />
      <path d="m7.5 7.5 2.5 1.2M15.5 6.7l-2 1.7M8.5 11.5v.5M14.5 11v.5M8.5 16c2.5 1.5 5.5 1 7-1" />
    </svg>
  );
}

interface ShoutProps {
  x: number;
  y: number;
  size: number;
  /** Keeps the word in its place, also before the font has arrived. */
  width: number;
  tone?: string;
  /** On paper it needs no outline. */
  isPlain?: boolean;
  children: string;
}

function Shout({ x, y, size, width, tone, isPlain, children }: ShoutProps) {
  return (
    <text
      className={isPlain ? styles.word : styles.shout}
      x={x}
      y={y}
      fontSize={size}
      textLength={width}
      lengthAdjust="spacingAndGlyphs"
      style={{ fill: tone }}
    >
      {children}
    </text>
  );
}

function Six({ x, y, tilt, tone }: { x: number; y: number; tilt: number; tone: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${tilt})`}>
      <rect className={styles.paper} x="-8" y="-12" width="16" height="25" rx="3" />
      <text className={styles.word} y="7.5" fontSize="20" style={{ fill: tone }}>
        6
      </text>
    </g>
  );
}

/** One of the many cards that the player with a face holds behind it. */
function HeldCard({ tilt, isBack }: { tilt: number; isBack?: boolean }) {
  return (
    <rect
      className={isBack ? styles.back : styles.paper}
      x="23"
      y="1.5"
      width="14"
      height="30"
      rx="2.5"
      transform={`rotate(${tilt} 30 32)`}
    />
  );
}
