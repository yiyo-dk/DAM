import type { ReactNode } from 'react';
import { Navbar, type NavbarProps } from '../Navbar';
import styles from './AppLayout.module.css';

export interface AppLayoutProps extends NavbarProps {
  children: ReactNode;
}

export function AppLayout({ children, ...navbarProps }: AppLayoutProps) {
  return (
    <div className={styles.shell}>
      <Navbar {...navbarProps} />
      <main className={styles.main}>{children}</main>
    </div>
  );
}
