import { useState } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { DEFAULT_NAV_BY_ROLE, type NavbarUser } from './types/navigation';
import { InteractiveBoard } from './views/InteractiveBoard';
import styles from './App.module.css';

const DEMO_USER: NavbarUser = {
  fullName: 'Coordinación DAM',
  role: 'ADMIN_DAM',
};

export function App() {
  const navItems = DEFAULT_NAV_BY_ROLE[DEMO_USER.role];
  const [activeNavId, setActiveNavId] = useState<string>(navItems[0].id);

  const activeItem =
    navItems.find((item) => item.id === activeNavId) ?? navItems[0];

  return (
    <AppLayout
      items={navItems}
      activeItemId={activeNavId}
      onSelectItem={setActiveNavId}
      user={DEMO_USER}
    >
      {activeNavId === 'despacho' ? (
        <InteractiveBoard />
      ) : (
        <section className={`${styles.workspace} dam-surface`}>
          <div className={`${styles.card} dam-inner`}>
            <p className="dam-field-label">Vista activa</p>
            <h1 className={styles.cardTitle}>{activeItem.label}</h1>
            <p className={styles.cardBody}>
              La barra de navegación fija está montada de forma permanente en{' '}
              <code>AppLayout</code> y se mantiene estática en la parte superior
              al desplazarse por cualquier vista de la aplicación.
            </p>
          </div>
        </section>
      )}
    </AppLayout>
  );
}
