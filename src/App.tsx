import styles from './App.module.css';

export function App() {
  return (
    <div className={styles.shell}>
      <header className={`${styles.topbar} dam-panel`}>
        <div className={styles.brand}>
          <span className={styles.brandCode}>DAM</span>
          <span className={styles.divider} aria-hidden="true" />
          <h1 className={styles.viewTitle}>Diálisis Aguda Móvil</h1>
        </div>
        <span className={`${styles.statusBadge} dam-mono`}>INICIALIZADO</span>
      </header>

      <main className={`${styles.workspace} dam-panel`}>
        <section className={`${styles.card} dam-surface`}>
          <p className="dam-field-label">Estado del proyecto</p>
          <h2 className={styles.cardTitle}>Base frontend lista</h2>
          <p className={styles.cardBody}>
            Aplicación inicializada con React 19, TypeScript, Vite y los design
            tokens definidos en <code>DESIGN.md</code>.
          </p>
        </section>
      </main>
    </div>
  );
}
