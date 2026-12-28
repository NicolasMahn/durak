import { dueSeats, openCards } from '../../game/rules';
import type { PlayerView } from '../../game/types';
import type { SeatView } from '../../shared/protocol';
import { FAULT_TEXTS } from './faults';
import type { Option } from './moves';
import { listNames, nameOf } from './presentation';

/** One sentence that says what the player can do now, or whom the table waits for. */
export function hintFor(
  view: PlayerView,
  seats: readonly (SeatView | null)[],
  chosen: Option | null,
): string {
  const { bout, seat, finished } = view;
  if (!bout) return '';
  if (chosen?.isCheat) return 'Das ist gegen die Regeln. Vielleicht merkt es keiner.';
  if (chosen?.fault) return FAULT_TEXTS[chosen.fault];

  const due = dueSeats(view);
  const isDue = due.includes(seat);
  const attacker = nameOf(seats, bout.attacker);
  const defender = nameOf(seats, bout.defender);
  if (finished.includes(seat) && !isDue) return 'Du bist raus und damit kein Durak!';

  if (seat === bout.defender) {
    if (bout.plays.length === 0) return `${attacker} greift dich an.`;
    if (bout.isTaking) {
      return isDue ? 'Passt alles, was du da nimmst?' : 'Du nimmst. Die anderen dürfen reinwerfen.';
    }
    if (openCards(bout.plays).length > 0) return 'Du wirst angegriffen.';
  } else if (isDue) {
    if (bout.plays.length === 0) return `Du greifst ${defender} an.`;
    return bout.isTaking ? `${defender} nimmt. Noch etwas reinwerfen?` : 'Noch etwas reinwerfen?';
  }
  if (due.length === 0) return '';
  const names = due.map((other) => nameOf(seats, other));
  return `${listNames(names)} ${names.length > 1 ? 'sind' : 'ist'} dran.`;
}
