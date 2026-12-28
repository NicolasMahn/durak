import { DEFAULT_OPTIONS, hasEnoughCards, type TableOptions } from '../game/options';

/** What this browser remembers: the player's name, their seat at each table, and how they play. */
const NAME = 'durak:name';
const LAST_TABLE = 'durak:last';
const OPTIONS = 'durak:options';
const tokenKey = (code: string) => `durak:table:${code}`;

export function rememberedName(): string {
  return localStorage.getItem(NAME) ?? '';
}

export function rememberSeat(code: string, token: string, name: string): void {
  localStorage.setItem(NAME, name);
  localStorage.setItem(LAST_TABLE, code);
  localStorage.setItem(tokenKey(code), token);
}

export function rememberedToken(code: string): string | null {
  return localStorage.getItem(tokenKey(code));
}

export function lastTable(): string | null {
  return localStorage.getItem(LAST_TABLE);
}

/** Stops the start page from offering the table, while its seat may still be taken. */
export function forgetLastTable(code: string): void {
  if (lastTable() === code) localStorage.removeItem(LAST_TABLE);
}

/** Only the seat with this token. The player may have a new one at the same table by now. */
export function forgetSeat(code: string, token: string): void {
  if (rememberedToken(code) !== token) return;
  localStorage.removeItem(tokenKey(code));
  forgetLastTable(code);
}

export function rememberOptions(options: TableOptions): void {
  localStorage.setItem(OPTIONS, JSON.stringify(options));
}

export function rememberedOptions(): TableOptions {
  try {
    const saved = JSON.parse(localStorage.getItem(OPTIONS) ?? '{}') as Partial<TableOptions>;
    const options = { ...DEFAULT_OPTIONS, ...saved };
    return hasEnoughCards(options) ? options : DEFAULT_OPTIONS;
  } catch {
    return DEFAULT_OPTIONS;
  }
}
