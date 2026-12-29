import { SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { DECK_SIZES } from '../../game/cards';
import { CHEATING, hasEnoughCards, PLAYER_COUNTS, type TableOptions } from '../../game/options';
import { ROOM_CODE } from '../../shared/protocol';
import { openTable } from '../api';
import { lastTable, rememberedName, rememberedOptions, rememberOptions } from '../memory';
import { Button, ButtonLink } from '../ui/Button';
import { Choice } from '../ui/Choice';
import { Sheet } from '../ui/Sheet';
import { CardFan } from './CardFan';
import styles from './lobby.module.css';
import { CHEATING_TEXTS, finerRules } from './optionTexts';
import { RuleChoices } from './RuleChoices';

interface Props {
  onSeated: (code: string, token: string, name: string) => void;
}

export function Home({ onSeated }: Props) {
  const [name, setName] = useState(rememberedName);
  const [options, setOptions] = useState(rememberedOptions);
  const [isChoosing, setChoosing] = useState(false);
  const [code, setCode] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const last = lastTable();

  const change = (part: Partial<TableOptions>) => {
    const changed = { ...options, ...part };
    // More players may need a bigger deck.
    const deck = hasEnoughCards(changed)
      ? changed.deck
      : DECK_SIZES.find((size) => hasEnoughCards({ ...changed, deck: size }));
    const next = { ...changed, deck: deck ?? changed.deck };
    setOptions(next);
    rememberOptions(next);
  };

  const open = async () => {
    setBusy(true);
    const token = crypto.randomUUID();
    const table = await openTable(name.trim(), token, options);
    setBusy(false);
    setFailed(typeof table === 'string');
    if (typeof table !== 'string') onSeated(table.code, token, name.trim());
  };

  return (
    <main className={styles.page}>
      <CardFan />
      <h1 className={styles.wordmark}>Durak</h1>

      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          void open();
        }}
      >
        <input
          className={styles.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Dein Name"
          aria-label="Dein Name"
          maxLength={16}
          autoComplete="given-name"
        />
        <Choice
          label="Spieler"
          isLabelled
          value={options.players}
          choices={PLAYER_COUNTS.map((players) => ({ value: players, text: String(players) }))}
          onChange={(players) => change({ players })}
        />
        <Choice
          label="Karten"
          isLabelled
          value={options.deck}
          choices={DECK_SIZES.map((deck) => ({
            value: deck,
            text: String(deck),
            isDisabled: !hasEnoughCards({ players: options.players, deck }),
          }))}
          onChange={(deck) => change({ deck })}
        />
        <Choice
          label="Schieben"
          value={options.passing}
          choices={[
            { value: true, text: 'Mit Schieben' },
            { value: false, text: 'Ohne Schieben' },
          ]}
          onChange={(passing) => change({ passing })}
        />
        <Choice
          label="Schummeln"
          value={options.cheating}
          choices={CHEATING.map((cheating) => ({
            value: cheating,
            text: CHEATING_TEXTS[cheating],
          }))}
          onChange={(cheating) => change({ cheating })}
        />
        <button type="button" className={styles.summary} onClick={() => setChoosing(true)}>
          <SlidersHorizontal size={18} aria-hidden="true" />
          {finerRules(options).join(' · ')}
        </button>
        <Button tone="primary" type="submit" disabled={isBusy || name.trim() === ''}>
          Tisch eröffnen
        </Button>
        {hasFailed && (
          <p className={styles.problem} role="alert">
            Das hat nicht geklappt. Versuch es gleich noch einmal.
          </p>
        )}
      </form>

      <form
        className={styles.join}
        onSubmit={(event) => {
          event.preventDefault();
          window.location.assign(`/${code}`);
        }}
      >
        <input
          className={styles.input}
          value={code}
          onChange={(event) => setCode(event.target.value.toUpperCase().trim())}
          placeholder="Tischcode"
          aria-label="Tischcode"
          maxLength={5}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
        />
        <Button type="submit" disabled={!ROOM_CODE.test(code)}>
          Beitreten
        </Button>
      </form>

      {last && (
        <a className={styles.back} href={`/${last}`}>
          Zurück an Tisch {last}
        </a>
      )}

      <ButtonLink href="https://games.nicolas-mahn.de">Weitere Spiele</ButtonLink>

      {isChoosing && (
        <Sheet label="Weitere Regeln" onClose={() => setChoosing(false)}>
          <RuleChoices options={options} onChange={change} />
        </Sheet>
      )}
    </main>
  );
}
