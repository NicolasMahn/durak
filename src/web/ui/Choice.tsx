import styles from './Choice.module.css';

interface Props<T> {
  /** Read out by screen readers, and shown when the choices do not speak for themselves. */
  label: string;
  isLabelled?: boolean;
  choices: readonly { value: T; text: string; isDisabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of alternatives with one of them chosen. */
export function Choice<T>({ label, isLabelled = false, choices, value, onChange }: Props<T>) {
  return (
    <div className={styles.row}>
      {isLabelled && (
        <span className={styles.label} aria-hidden="true">
          {label}
        </span>
      )}
      <div className={styles.choices} role="radiogroup" aria-label={label}>
        {choices.map((choice) => (
          <button
            key={choice.text}
            type="button"
            role="radio"
            aria-checked={choice.value === value}
            disabled={choice.isDisabled}
            className={styles.choice}
            onClick={() => onChange(choice.value)}
          >
            {choice.text}
          </button>
        ))}
      </div>
    </div>
  );
}
