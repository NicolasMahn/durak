import type { TableOptions } from '../../game/options';
import styles from './sheets.module.css';

/** The rules of this table. What it left out is not mentioned. */
export function Rules({ options }: { options: TableOptions }) {
  const { passing, throwers, cheating, draw, clock } = options;
  return (
    <div className={styles.rules}>
      <p>
        Werde alle Karten los. Wer am Ende als Einziger noch welche hat, ist der <b>Durak</b>, der
        Dumme.
      </p>
      <h2>Angreifen</h2>
      <p>
        Der Angreifer spielt eine Karte oder mehrere gleiche gegen den Nächsten aus. Danach dürfen{' '}
        {throwers === 'all' ? 'er und alle anderen' : 'er und der Nachbar auf der anderen Seite'}{' '}
        Karten reinwerfen, deren Wert schon auf dem Tisch liegt. Mehr als sechs Karten hat ein
        Angriff nie, und vor dem ersten geschlagenen nur fünf.
      </p>
      <h2>Verteidigen</h2>
      <p>
        Eine höhere Karte derselben Farbe schlägt, und jeder Trumpf schlägt alle anderen Farben. Wer
        alles schlägt, greift als Nächster an. Wer nicht kann oder will, nimmt alle Karten und setzt
        aus.
      </p>
      {passing && (
        <>
          <h2>Schieben</h2>
          <p>
            Hast du noch nichts geschlagen, kannst du eine Karte mit dem gleichen Wert dazulegen.
            Dann muss sich der Nächste gegen alle verteidigen.
          </p>
        </>
      )}
      <h2>Nachziehen</h2>
      <p>
        Nach jedem Angriff füllen alle auf sechs Karten auf, zuerst der Angreifer, zuletzt der
        Verteidiger. Die offene Karte unter dem Stapel bestimmt den Trumpf und wird als letzte
        gezogen.
      </p>
      {cheating !== 'fair' && (
        <>
          <h2>Schummeln</h2>
          <p>
            Du darfst Karten legen, die nicht passen, solange es keiner merkt. Tippe auf eine
            verdächtige Karte, um sie anzuzweifeln.
          </p>
          {cheating === 'anything' && (
            <p>
              Über die Maske kannst du einmal pro Angriff eine Karte verschwinden lassen, jemandem
              unterschieben, gegen den Trumpf tauschen oder jemandem in die Karten schauen. Die
              anderen sehen dabei kurz eine Maske an dir, aber nicht die Karte. Tippe auf den
              Spieler, um ihn zu beschuldigen. Das geht bis zum Ende des nächsten Angriffs.
            </p>
          )}
          <p>
            Wer erwischt wird, macht es rückgängig und muss für den Rest der Runde ehrlich spielen.
            Wer jemanden zu Unrecht beschuldigt, zieht eine Strafkarte und muss auch ehrlich
            spielen.
          </p>
        </>
      )}
      <h2>Das Ende</h2>
      <p>
        {draw
          ? 'Werden die letzten beiden im selben Angriff fertig, gibt es keinen Durak.'
          : 'Werden die letzten beiden im selben Angriff fertig, verliert der Verteidiger.'}
        {clock &&
          ` Wer länger als ${clock} Sekunden überlegt, nimmt, passt oder spielt seine kleinste Karte.`}
      </p>
    </div>
  );
}
