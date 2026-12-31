import { Share2 } from 'lucide-react';
import { useState } from 'react';
import type { PlayerMessage, RoomView } from '../../shared/protocol';
import { BotLevelChoice } from '../ui/BotLevelChoice';
import { Button } from '../ui/Button';
import styles from './lobby.module.css';
import { cheatingNote, rulesSummary } from './optionTexts';

interface Props {
  room: RoomView;
  send: (message: PlayerMessage) => void;
  onLeave: () => void;
}

export function Lobby({ room, send, onLeave }: Props) {
  const [hasCopied, setCopied] = useState(false);
  const empty = room.seats.filter((seat) => !seat).length;

  const invite = async () => {
    const url = window.location.href;
    // Not every browser can share, whatever the types say.
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (navigator.share) {
      // Closing the share dialog is not an error worth showing.
      await navigator.share({ title: 'Durak', url }).catch(() => undefined);
    } else {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    }
  };

  return (
    <main className={styles.page}>
      <p className={styles.code} aria-label={`Tischcode ${room.code}`}>
        {room.code}
      </p>
      <Button onClick={() => void invite()}>
        <Share2 size={18} />
        {hasCopied ? 'Link kopiert' : 'Link verschicken'}
      </Button>

      <ol className={styles.seats}>
        {room.seats.map((occupant, seat) => (
          <li key={seat}>
            {occupant ? (
              <span className={styles.taken} data-me={seat === room.seat}>
                {occupant.name}
                {seat === room.seat && ' (du)'}
              </span>
            ) : (
              <button
                type="button"
                className={styles.free}
                onClick={() => send({ type: 'sit', seat })}
              >
                Hier sitzen
              </button>
            )}
          </li>
        ))}
      </ol>
      <p className={styles.note}>
        {cheatingNote(room.options)}
        <br />
        {rulesSummary(room.options)}
      </p>

      {empty > 0 && (
        <BotLevelChoice
          level={room.botLevel}
          onChange={(level) => send({ type: 'botLevel', level })}
        />
      )}
      <Button tone="primary" onClick={() => send({ type: 'start' })}>
        {empty === 0 ? 'Karten geben' : `Mit ${empty} ${empty === 1 ? 'Bot' : 'Bots'} starten`}
      </Button>
      <button type="button" className={styles.back} onClick={onLeave}>
        Tisch verlassen
      </button>
    </main>
  );
}
