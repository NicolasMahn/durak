import { useEffect, useState } from 'react';
import type { RoomInvitation } from '../../shared/protocol';
import { invitationTo, joinTable } from '../api';
import { rememberedName } from '../memory';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { CardFan } from './CardFan';
import styles from './lobby.module.css';
import { cheatingNote, rulesSummary } from './optionTexts';

const RETRY_MS = 3000;

interface Props {
  code: string;
  onSeated: (token: string, name: string) => void;
  onHome: () => void;
}

export function Join({ code, onSeated, onHome }: Props) {
  const [name, setName] = useState(rememberedName);
  const [invitation, setInvitation] = useState<RoomInvitation | 'loading' | 'missing'>('loading');
  const [isBusy, setBusy] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  // The same for every try, so a lost answer does not leave a second person at the table.
  const [token] = useState(() => crypto.randomUUID());

  useEffect(() => {
    if (invitation !== 'loading') return;
    let timer: number | undefined;
    let isCurrent = true;
    const load = async () => {
      const found = await invitationTo(code);
      if (!isCurrent) return;
      setFailed(found === 'unreachable');
      if (found === 'unreachable') timer = window.setTimeout(() => void load(), RETRY_MS);
      else setInvitation(found === 'refused' ? 'missing' : found);
    };
    void load();
    return () => {
      isCurrent = false;
      window.clearTimeout(timer);
    };
  }, [code, invitation]);

  if (invitation === 'loading') {
    return (
      <Notice>{hasFailed ? 'Kein Netz, ich versuche es weiter …' : 'Ich verbinde dich …'}</Notice>
    );
  }

  const join = async () => {
    setBusy(true);
    const seat = await joinTable(code, name.trim(), token);
    if (typeof seat !== 'string') {
      onSeated(token, name.trim());
      return;
    }
    setBusy(false);
    setFailed(seat === 'unreachable');
    if (seat === 'refused') setInvitation('loading');
  };

  if (invitation === 'missing' || !invitation.canJoin) {
    return (
      <main className={styles.page}>
        <CardFan />
        <p className={styles.lead}>
          {invitation === 'missing' ? `Tisch ${code} gibt es nicht mehr.` : 'Der Tisch ist voll.'}
        </p>
        <Button tone="primary" onClick={onHome}>
          Eigenen Tisch eröffnen
        </Button>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <CardFan />
      <p className={styles.lead}>
        {invitation.names.length > 0
          ? `${new Intl.ListFormat('de').format(invitation.names)} ${invitation.names.length > 1 ? 'warten' : 'wartet'} auf dich.`
          : 'An diesem Tisch ist noch Platz.'}
      </p>
      <p className={styles.note}>
        {cheatingNote(invitation.options)}
        <br />
        {rulesSummary(invitation.options)}
      </p>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          void join();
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
        <Button tone="primary" type="submit" disabled={isBusy || name.trim() === ''}>
          Mitspielen
        </Button>
        {hasFailed && (
          <p className={styles.problem} role="alert">
            Kein Netz. Versuch es gleich noch einmal.
          </p>
        )}
      </form>
    </main>
  );
}
