import { useState, useSyncExternalStore } from 'react';
import { RoomConnection, type ConnectionState } from './connection';
import { Lobby } from './lobby/Lobby';
import { animateCards } from './table/animateCards';
import { Table } from './table/Table';
import { Notice } from './ui/Notice';

interface Props {
  code: string;
  token: string;
  /** The player wants to go. The seat may still be theirs, until the server has heard of it. */
  onLeave: () => void;
  /** The seat is not theirs any more, because they left or because the table is gone. */
  onSeatLost: () => void;
}

export function Room({ code, token, onLeave, onSeatLost }: Props) {
  const [connection] = useState(() => new RoomConnection(code, token, animateCards, onSeatLost));
  const state = useSyncExternalStore(connection.subscribe, connection.current);
  const { room } = state;
  const trouble = troubleWith(state);

  const leave = () => {
    connection.send({ type: 'leave' });
    onLeave();
  };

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
          reactions={state.reactions}
          send={connection.send}
          onReact={state.status === 'open' ? connection.react : null}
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
