import styles from './Notice.module.css';

/** What is wrong with the connection. It stays hidden at first, because most gaps are short. */
export function Notice({ children }: { children: string }) {
  return (
    <p className={styles.notice} role="status">
      {children}
    </p>
  );
}
