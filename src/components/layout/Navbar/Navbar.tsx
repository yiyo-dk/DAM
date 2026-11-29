import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  ROLE_LABELS,
  type NavItem,
  type NavbarUser,
} from '../../../types/navigation';
import styles from './Navbar.module.css';

export interface NavbarProps {
  items: NavItem[];
  activeItemId: string;
  onSelectItem: (itemId: string) => void;
  user?: NavbarUser | null;
  onLogout?: () => void;
  onBrandClick?: () => void;
  rightSlot?: ReactNode;
}

export function Navbar({
  items,
  activeItemId,
  onSelectItem,
  user,
  onLogout,
  onBrandClick,
  rightSlot,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const mobileMenuId = useId();
  const shellRef = useRef<HTMLDivElement>(null);
  const toggleBtnRef = useRef<HTMLButtonElement>(null);

  const activeItem = items.find((item) => item.id === activeItemId) ?? items[0];

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        toggleBtnRef.current?.focus();
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (shellRef.current && !shellRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handlePointerDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handlePointerDown);
    };
  }, [menuOpen]);

  function handleSelect(itemId: string) {
    onSelectItem(itemId);
    setMenuOpen(false);
  }

  function handleBrand() {
    setMenuOpen(false);
    if (onBrandClick) {
      onBrandClick();
    } else if (items[0]) {
      onSelectItem(items[0].id);
    }
  }

  return (
    <div ref={shellRef} className={styles.fixedShell}>
      <header className={styles.navbar}>
        <div className={styles.leftGroup}>
          <button
            type="button"
            className={styles.brandButton}
            onClick={handleBrand}
            aria-label="DAM — Ir al inicio"
          >
            <span className={styles.brandCode}>DAM</span>
          </button>

          <span className={styles.divider} aria-hidden="true" />

          {activeItem && (
            <span className={styles.mobileActiveTitle}>{activeItem.label}</span>
          )}

          <nav className={styles.desktopNav} aria-label="Navegación principal">
            <ul className={styles.navList}>
              {items.map((item) => {
                const isActive = item.id === activeItemId;
                return (
                  <li key={item.id} className={styles.navItem}>
                    <button
                      type="button"
                      className={`${styles.navButton} ${
                        isActive ? styles.navButtonActive : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelect(item.id)}
                    >
                      <span>{item.label}</span>
                      {typeof item.badgeCount === 'number' &&
                        item.badgeCount > 0 && (
                          <span className={`${styles.countBadge} dam-mono`}>
                            {item.badgeCount}
                          </span>
                        )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className={styles.rightGroup}>
          {rightSlot && <div className={styles.rightSlot}>{rightSlot}</div>}

          {user && (
            <div className={styles.userSection}>
              <div className={styles.userMeta}>
                <span className={styles.userName}>{user.fullName}</span>
                {user.institutionName && (
                  <span className={`${styles.institutionName} dam-mono`}>
                    {user.institutionName}
                  </span>
                )}
              </div>

              <span
                className={`${styles.roleBadge} ${styles[`role_${user.role}`]} dam-mono`}
              >
                {ROLE_LABELS[user.role]}
              </span>

              {onLogout && (
                <button
                  type="button"
                  className={styles.logoutButton}
                  onClick={onLogout}
                >
                  Cerrar sesión
                </button>
              )}
            </div>
          )}

          <button
            ref={toggleBtnRef}
            type="button"
            className={styles.menuToggle}
            aria-expanded={menuOpen}
            aria-controls={mobileMenuId}
            aria-label={menuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className={styles.menuIcon} aria-hidden="true">
              <span className={styles.menuLine} />
              <span className={styles.menuLine} />
              <span className={styles.menuLine} />
            </span>
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          id={mobileMenuId}
          className={styles.mobilePanel}
          role="region"
          aria-label="Menú móvil"
        >
          <nav aria-label="Navegación móvil">
            <ul className={styles.mobileNavList}>
              {items.map((item) => {
                const isActive = item.id === activeItemId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      className={`${styles.mobileNavButton} ${
                        isActive ? styles.mobileNavButtonActive : ''
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelect(item.id)}
                    >
                      <span>{item.label}</span>
                      {typeof item.badgeCount === 'number' &&
                        item.badgeCount > 0 && (
                          <span className={`${styles.countBadge} dam-mono`}>
                            {item.badgeCount}
                          </span>
                        )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          {user && (
            <div className={styles.mobileUserBox}>
              <div className={styles.mobileUserHeader}>
                <div className={styles.mobileUserIdentity}>
                  <span className={styles.userName}>{user.fullName}</span>
                  {user.institutionName && (
                    <span className={`${styles.institutionName} dam-mono`}>
                      {user.institutionName}
                    </span>
                  )}
                </div>
                <span
                  className={`${styles.roleBadge} ${styles[`role_${user.role}`]} dam-mono`}
                >
                  {ROLE_LABELS[user.role]}
                </span>
              </div>

              {onLogout && (
                <button
                  type="button"
                  className={styles.mobileLogoutButton}
                  onClick={() => {
                    setMenuOpen(false);
                    onLogout();
                  }}
                >
                  Cerrar sesión
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
