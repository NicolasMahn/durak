import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from 'react';
import styles from './Button.module.css';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'primary' | 'plain' | 'sly';
}

export function Button({ tone = 'plain', className = '', ...props }: Props) {
  return (
    <button type="button" className={`${styles.button} ${styles[tone]} ${className}`} {...props} />
  );
}

/** Leads to another page, and stays quieter than the buttons that act on this one. */
export function ButtonLink({ className = '', ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={`${styles.button} ${styles.quiet} ${className}`} {...props} />;
}
