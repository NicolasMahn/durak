import { useEffect, useState, useSyncExternalStore } from 'react';
import { RoomConnection } from './connection';
import { Lobby } from './lobby/Lobby';
import { animateCards } from './table/animateCards';
import { Table } from './table/Table';
import styles from './Room.module.css';

interface Props {
  code: string;
  token: string;
  onLeave: (hasGivenUpSeat: boolean) => void;
  onUnknown: () => void;
}

export function Room({ code, token, onLeave, onUnknown }: Props) {
  const [connection] = useState(() => new RoomConnection(code, token, animateCards));
  const state = useSyncExternalStore(connection.subscribe, connection.current);
  const { room, status } = state;

  useEffect(() => {
    if (status === 'unknown') onUnknown();
  }, [status, onUnknown]);

  const leave = () => onLeave(connection.send({ type: 'leave' }));

  return (
    <>
      {status === 'lost' && (
        <p className={styles.lost} role="status">
          Verbindung weg, ich versuche es weiter …
        </p>
      )}
      {room?.game ? (
        <Table
          key={room.game.round}
          room={room}
          game={room.game}
          refusal={state.refusal}
          isWaiting={state.isWaiting || status !== 'open'}
          send={connection.send}
          onLeave={leave}
        />
      ) : (
        room && <Lobby room={room} send={connection.send} onLeave={leave} />
      )}
    </>
  );
}
