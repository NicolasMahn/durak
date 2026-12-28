import { useCallback, useState, useSyncExternalStore } from 'react';
import { ROOM_CODE } from '../shared/protocol';
import { Home } from './lobby/Home';
import { Join } from './lobby/Join';
import { forgetLastTable, forgetSeat, rememberedToken, rememberSeat } from './memory';
import { Room } from './Room';

function subscribeToAddress(listener: () => void) {
  window.addEventListener('popstate', listener);
  return () => window.removeEventListener('popstate', listener);
}

function goTo(path: string) {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function App() {
  const path = useSyncExternalStore(subscribeToAddress, () => window.location.pathname);
  const code = path.slice(1).toUpperCase();
  return ROOM_CODE.test(code) ? <Table key={code} code={code} /> : <Home onSeated={enter} />;
}

function enter(code: string, token: string, name: string) {
  rememberSeat(code, token, name);
  goTo(`/${code}`);
}

function Table({ code }: { code: string }) {
  const [token, setToken] = useState(() => rememberedToken(code));
  const loseSeat = useCallback(() => {
    forgetSeat(code);
    setToken(null);
  }, [code]);

  const leave = () => {
    forgetLastTable(code);
    goTo('/');
  };

  if (token) return <Room code={code} token={token} onLeave={leave} onSeatLost={loseSeat} />;
  return (
    <Join
      code={code}
      onSeated={(newToken, name) => {
        rememberSeat(code, newToken, name);
        setToken(newToken);
      }}
      onHome={() => goTo('/')}
    />
  );
}
