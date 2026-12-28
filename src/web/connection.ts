import {
  CLOSE_UNKNOWN,
  type ClientRequest,
  type PlayerMessage,
  type Refusal,
  type RoomView,
  type ServerMessage,
} from '../shared/protocol';

export interface ConnectionState {
  status: 'connecting' | 'open' | 'lost';
  room: RoomView | null;
  /** The server's answer to the last move, if it refused it. */
  refusal: Refusal | null;
  /** A move is on its way, or waits for a connection. */
  isWaiting: boolean;
}

/** Runs the screen update for a new table state. The table uses it to animate the cards. */
export type Present = (before: RoomView | null, after: RoomView, update: () => void) => void;

const RETRY_MS = [300, 1000, 2000, 4000];
/**
 * Without a word from the server for this long, a connection counts as dead even if it looks open.
 * Every failed try waits longer, because a slow network is not a dead one.
 */
const PATIENCE_MS = [4000, 5000, 8000, 12_000];
/** How often a quiet connection has to show that it still works. */
const PING_MS = 4000;

const step = (steps: readonly number[], count: number) => steps[Math.min(count, steps.length - 1)];

/** Keeps one seat connected to the server, and makes sure that every request arrives once. */
export class RoomConnection {
  readonly #url: string;
  readonly #token: string;
  readonly #present: Present;
  readonly #onSeatLost: () => void;
  readonly #listeners = new Set<() => void>();
  #state: ConnectionState = {
    status: 'connecting',
    room: null,
    refusal: null,
    isWaiting: false,
  };
  #socket: WebSocket | null = null;
  /** What the server has not answered yet, in order. A new connection sends it again. */
  #unanswered: ClientRequest[] = [];
  #failures = 0;
  /** The one thing that happens next if the server stays silent. */
  #timer: number | undefined;

  constructor(code: string, token: string, present: Present, onSeatLost: () => void) {
    const { protocol, host } = window.location;
    this.#url = `${protocol === 'https:' ? 'wss' : 'ws'}://${host}/api/rooms/${code}/live`;
    this.#token = token;
    this.#present = present;
    this.#onSeatLost = onSeatLost;
  }

  /** Connects for as long as somebody listens, and until the server knows that they left. */
  readonly subscribe = (listener: () => void): (() => void) => {
    if (this.#listeners.size === 0) this.#open();
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0 && !this.#isLeaving) this.#close();
    };
  };

  readonly current = (): ConnectionState => this.#state;

  /** Without a connection the message waits for the next one. */
  readonly send = (message: PlayerMessage): void => {
    const request = { id: crypto.randomUUID(), message };
    this.#unanswered.push(request);
    this.#update(message.type === 'play' ? { refusal: null } : {});
    const socket = this.#socket;
    if (socket?.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify(request));
    // Older requests are already being waited for.
    if (this.#unanswered.length === 1) this.#expectAnswer();
  };

  get #isLeaving(): boolean {
    return this.#unanswered.some(({ message }) => message.type === 'leave');
  }

  #open(): void {
    document.addEventListener('visibilitychange', this.#onVisible);
    window.addEventListener('online', this.#reconnect);
    window.addEventListener('offline', this.#giveUp);
    this.#connect();
  }

  #close(): void {
    document.removeEventListener('visibilitychange', this.#onVisible);
    window.removeEventListener('online', this.#reconnect);
    window.removeEventListener('offline', this.#giveUp);
    window.clearTimeout(this.#timer);
    this.#drop();
  }

  /** A phone that slept may hold a dead connection that still looks open. */
  readonly #onVisible = () => {
    if (document.visibilityState === 'visible') this.#reconnect();
  };

  readonly #reconnect = () => {
    this.#drop();
    this.#connect();
  };

  readonly #giveUp = () => {
    this.#drop();
    this.#retry();
  };

  #retry(): void {
    this.#update({ status: 'lost' });
    this.#plan(step(RETRY_MS, this.#failures++), () => this.#connect());
  }

  #plan(ms: number | undefined, run: () => void): void {
    window.clearTimeout(this.#timer);
    this.#timer = window.setTimeout(run, ms);
  }

  #expectAnswer(): void {
    this.#plan(step(PATIENCE_MS, this.#failures), this.#giveUp);
  }

  #drop(): void {
    const socket = this.#socket;
    this.#socket = null;
    socket?.close();
  }

  #connect(): void {
    const socket = new WebSocket(this.#url);
    const send = (request: ClientRequest) => socket.send(JSON.stringify(request));
    this.#socket = socket;
    this.#expectAnswer();
    socket.onopen = () => {
      send({ id: crypto.randomUUID(), message: { type: 'hello', token: this.#token } });
      this.#unanswered.forEach(send);
    };
    socket.onmessage = ({ data }: MessageEvent<string>) => {
      if (this.#socket !== socket) return;
      const message = JSON.parse(data) as ServerMessage;
      this.#failures = 0;
      if (message.type === 'room') this.#show(message.room);
      else this.#settle(message);
      if (this.#socket !== socket) return;
      if (this.#unanswered.length === 0) {
        this.#plan(PING_MS, () => {
          send({ id: crypto.randomUUID(), message: { type: 'ping' } });
          this.#expectAnswer();
        });
      } else if (message.type === 'answer') {
        // Only an answer counts here. What the others do says nothing about our requests.
        this.#expectAnswer();
      }
    };
    socket.onclose = ({ code }) => {
      if (this.#socket !== socket) return;
      this.#socket = null;
      if (code === CLOSE_UNKNOWN) this.#loseSeat();
      else this.#retry();
    };
  }

  #show(room: RoomView): void {
    if (this.#isLeaving) return;
    this.#present(this.#state.room, room, () =>
      this.#update({ status: 'open', room, refusal: null }),
    );
  }

  #settle({ id, refusal }: ServerMessage & { type: 'answer' }): void {
    const wasLeaving = this.#isLeaving;
    this.#unanswered = this.#unanswered.filter((request) => request.id !== id);
    if (wasLeaving && !this.#isLeaving) return this.#loseSeat();
    this.#update(refusal ? { refusal } : {});
  }

  #loseSeat(): void {
    this.#close();
    this.#onSeatLost();
  }

  #update(change: Partial<ConnectionState>): void {
    const isWaiting = this.#unanswered.some(({ message }) => message.type === 'play');
    this.#state = { ...this.#state, ...change, isWaiting };
    for (const listener of this.#listeners) listener();
  }
}
