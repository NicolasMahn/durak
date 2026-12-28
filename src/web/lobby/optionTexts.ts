import type { Cheating, TableOptions } from '../../game/options';

export const CHEATING_TEXTS: Record<Cheating, string> = {
  fair: 'Ehrlich',
  cards: 'Falsche Karten',
  anything: 'Alle Tricks',
};

/** What a table agreed on in one line, except for how honest it is. */
export function rulesSummary({ deck, passing, throwers, draw, clock }: TableOptions): string {
  return [
    `${deck} Karten`,
    passing ? 'mit Schieben' : 'ohne Schieben',
    throwers === 'all' ? 'alle werfen rein' : 'nur Nachbarn werfen rein',
    draw ? 'Unentschieden möglich' : 'einer verliert immer',
    ...(clock ? [`${clock} Sekunden Zeit`] : []),
  ].join(' · ');
}

const CHEATING_NOTES: Record<Cheating, string> = {
  fair: 'Hier wird ehrlich gespielt.',
  cards: 'Falsche Karten sind erlaubt, wenn es keiner merkt.',
  anything: 'Schummeln ist erlaubt, wenn es keiner merkt.',
};

export function cheatingNote({ cheating }: TableOptions): string {
  return CHEATING_NOTES[cheating];
}
