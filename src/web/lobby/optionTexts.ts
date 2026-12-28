import type { Cheating, TableOptions } from '../../game/options';

export const CHEATING_TEXTS: Record<Cheating, string> = {
  fair: 'Ehrlich',
  cards: 'Falsche Karten',
  anything: 'Alle Tricks',
};

/** The rules that the start page does not show by themselves. */
export function finerRules({ throwers, draw, clock }: TableOptions): string[] {
  return [
    throwers === 'all' ? 'alle werfen rein' : 'nur Nachbarn werfen rein',
    draw ? 'Unentschieden möglich' : 'einer verliert immer',
    clock ? `${clock} Sekunden Zeit` : 'ohne Zeitlimit',
  ];
}

/** What a table agreed on in one line, except for how honest it is. */
export function rulesSummary(options: TableOptions): string {
  const { deck, passing } = options;
  return [
    `${deck} Karten`,
    passing ? 'mit Schieben' : 'ohne Schieben',
    ...finerRules(options),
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
