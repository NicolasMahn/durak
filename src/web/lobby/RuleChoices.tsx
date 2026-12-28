import { DECK_SIZES } from '../../game/cards';
import { CLOCKS, hasEnoughCards, type TableOptions, type Throwers } from '../../game/options';
import { Choice } from '../ui/Choice';
import styles from './lobby.module.css';

interface Props {
  options: TableOptions;
  onChange: (change: Partial<TableOptions>) => void;
}

export function RuleChoices({ options, onChange }: Props) {
  return (
    <div className={styles.rules}>
      <Choice
        label="Karten"
        isLabelled
        value={options.deck}
        choices={DECK_SIZES.map((deck) => ({
          value: deck,
          text: String(deck),
          isDisabled: !hasEnoughCards({ players: options.players, deck }),
        }))}
        onChange={(deck) => onChange({ deck })}
      />
      <Choice
        label="Bedenkzeit"
        isLabelled
        value={options.clock}
        choices={CLOCKS.map((clock) => ({ value: clock, text: clock ? `${clock} s` : 'ohne' }))}
        onChange={(clock) => onChange({ clock })}
      />
      <Choice
        label="Schieben"
        value={options.passing}
        choices={[
          { value: true, text: 'Mit Schieben' },
          { value: false, text: 'Ohne Schieben' },
        ]}
        onChange={(passing) => onChange({ passing })}
      />
      <Choice<Throwers>
        label="Reinwerfen"
        value={options.throwers}
        choices={[
          { value: 'all', text: 'Alle werfen rein' },
          { value: 'neighbours', text: 'Nur Nachbarn' },
        ]}
        onChange={(throwers) => onChange({ throwers })}
      />
      <Choice
        label="Unentschieden"
        value={options.draw}
        choices={[
          { value: true, text: 'Unentschieden möglich' },
          { value: false, text: 'Einer verliert immer' },
        ]}
        onChange={(draw) => onChange({ draw })}
      />
    </div>
  );
}
