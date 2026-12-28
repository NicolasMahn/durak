import type { ReactNode } from 'react';
import type { Cheat, PlayerView } from '../../game/types';
import type { ClientMessage, RoomView } from '../../shared/protocol';
import { Button } from '../ui/Button';
import { Sheet } from '../ui/Sheet';
import { CardChip } from './CardFace';
import { FoolsCap } from './FoolsCap';
import { listNames, nameOf } from './presentation';
import styles from './sheets.module.css';
import { Tally } from './Tally';

interface Props {
  room: RoomView;
  game: PlayerView;
  send: (message: ClientMessage) => void;
  onLeave: () => void;
}

export function RoundOver({ room, game, send, onLeave }: Props) {
  const isReady = room.ready.includes(room.seat);
  const missing = room.seats.flatMap((seat, index) =>
    seat?.kind === 'human' && seat.connected && !room.ready.includes(index) ? [seat.name] : [],
  );
  const durak = game.results.at(-1)?.durak ?? null;
  const unnoticed = game.confessions.filter(({ caughtBy }) => caughtBy === null);
  return (
    <Sheet label="Ergebnis der Runde">
      <div className={styles.result}>
        {durak !== null && (
          <span className={styles.cap}>
            <FoolsCap size={84} />
          </span>
        )}
        <p className={styles.headline}>
          {durak === null
            ? 'Unentschieden, keiner ist der Durak'
            : durak === game.seat
              ? 'Du bist der Durak!'
              : `${nameOf(room.seats, durak)} ist der Durak!`}
        </p>
        <Tally view={game} seats={room.seats} />
        {unnoticed.length > 0 && (
          <div className={styles.confessions}>
            <p>Das hat keiner gemerkt:</p>
            <ul>
              {unnoticed.map((cheat) => (
                <li key={cheat.id}>{confession(cheat, game.seat, room)}</li>
              ))}
            </ul>
          </div>
        )}
        <Button tone="primary" disabled={isReady} onClick={() => send({ type: 'ready' })}>
          {isReady && missing.length > 0 ? `Warten auf ${listNames(missing)} …` : 'Noch eine Runde'}
        </Button>
        <Button onClick={onLeave}>Tisch verlassen</Button>
      </div>
    </Sheet>
  );
}

function confession(cheat: Cheat, me: number, { seats }: RoomView): ReactNode {
  const isMe = cheat.seat === me;
  const who = isMe ? 'Du hast' : `${nameOf(seats, cheat.seat)} hat`;
  const target = cheat.target === me ? 'dir' : nameOf(seats, cheat.target);
  const [card, taken] = cheat.cards.map((each) => <CardChip key={each.id} card={each} />);
  switch (cheat.type) {
    case 'wrongCard':
      return (
        <>
          {who}{' '}
          {cheat.cards.map((each) => (
            <CardChip key={each.id} card={each} />
          ))}{' '}
          falsch gelegt.
        </>
      );
    case 'hide':
      return (
        <>
          {who} {card} verschwinden lassen.
        </>
      );
    case 'slip':
      return (
        <>
          {who} {target} {card} untergeschoben.
        </>
      );
    case 'swapTrump':
      return (
        <>
          {who} {card} gegen {taken} getauscht.
        </>
      );
    case 'peek':
      return `${who} ${target} in die Karten geschaut.`;
  }
}
