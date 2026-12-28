import { useEffect, useState, useSyncExternalStore } from 'react';
import { RoomConnection, type ConnectionState } from './connection';
import { Lobby } from './lobby/Lobby';
import { animateCards } from './table/animateCards';
import { Table } from './table/Table';
import { Notice } from './ui/Notice';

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
  const trouble = troubleWith(state);

  useEffect(() => {
    if (status === 'unknown') onUnknown();
  }, [status, onUnknown]);

  const leave = () => onLeave(connection.send({ type: 'leave' }));

  return (
    <>
      {trouble && <Notice>{trouble}</Notice>}
      {room?.game ? (
        <Table
          key={room.game.round}
          room={room}
          game={room.game}
          refusal={state.refusal}
          isWaiting={state.isWaiting}
          send={connection.send}
          onLeave={leave}
        />
      ) : (
        room && <Lobby room={room} send={connection.send} onLeave={leave} />
      )}
    </>
  );
}

function troubleWith({ status, room, isWaiting }: ConnectionState): string | null {
  if (status === 'lost') {
    return isWaiting ? 'Kein Netz. Dein Zug kommt noch an.' : 'Kein Netz, ich versuche es weiter …';
  }
  if (isWaiting) return 'Langsames Netz, dein Zug ist unterwegs …';
  return room ? null : 'Ich verbinde dich …';
}
