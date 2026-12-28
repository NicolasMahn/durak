import { CLOCKS, type TableOptions, type Throwers } from '../../game/options';
import { Choice } from '../ui/Choice';
import styles from './lobby.module.css';

interface Props {
  options: TableOptions;
  onChange: (change: Partial<TableOptions>) => void;
}

/** The rules that hardly anybody changes. The others are on the start page itself. */
export function RuleChoices({ options, onChange }: Props) {
  return (
    <div className={styles.rules}>
      <Choice
        label="Bedenkzeit"
        isLabelled
        value={options.clock}
        choices={CLOCKS.map((clock) => ({ value: clock, text: clock ? `${clock} s` : 'ohne' }))}
        onChange={(clock) => onChange({ clock })}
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
