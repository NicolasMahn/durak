import type { TableOptions } from '../game/options';
import type { RoomInvitation } from '../shared/protocol';

/** Long enough for a weak network, and short enough that nobody waits for nothing. */
const TIMEOUT_MS = 10_000;

/** `refused` is final. After `unreachable` it is worth another try. */
type Reply<T> = T | 'refused' | 'unreachable';

async function request<T>(path: string, body?: unknown): Promise<Reply<T>> {
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return (await response.json()) as T;
    // The proxy answers for a server that restarts, and too many tries only need a pause.
    return response.status >= 500 || response.status === 429 ? 'unreachable' : 'refused';
  } catch {
    return 'unreachable';
  }
}

export const openTable = (name: string, token: string, options: TableOptions) =>
  request<{ code: string }>('/api/rooms', { name, token, options });

export const joinTable = (code: string, name: string, token: string) =>
  request<object>(`/api/rooms/${code}/players`, { name, token });

export const invitationTo = (code: string) => request<RoomInvitation>(`/api/rooms/${code}`);
