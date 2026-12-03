import { useId, useState, type FormEvent } from 'react';
import { signIn } from '../../api';
import { Button } from '../../components/ui/Button';
import demoAccounts from '../../data/demoAccounts.json';
import { ROLE_LABELS, type UserRole } from '../../types/navigation';
import type { UserProfile } from '../../types/therapy';
import styles from './Login.module.css';

export interface LoginProps {
  onSignedIn: (user: UserProfile) => void;
}

export function Login({ onSignedIn }: LoginProps) {
  const emailId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const missingEmail = touched && email.trim() === '';
  const missingPassword = touched && password === '';

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    setError(null);
    if (email.trim() === '' || password === '') return;

    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setError(result.error.message);
      return;
    }
    onSignedIn(result.data);
  }

  function fillAccount(accountEmail: string) {
    setEmail(accountEmail);
    setPassword(demoAccounts.password);
    setError(null);
    setTouched(false);
  }

  return (
    <div className={styles.page}>
      <main className={`${styles.card} dam-surface`}>
        <header className={styles.header}>
          <span className={styles.brand}>DAM</span>
          <h1 className={styles.title}>Iniciar sesión</h1>
          <p className={styles.subtitle}>
            Diálisis Aguda Móvil — coordinación clínica y despacho.
          </p>
        </header>

        <form className={styles.form} onSubmit={handleSubmit} noValidate>
          <div className={styles.field}>
            <label htmlFor={emailId} className="dam-field-label">
              Correo
            </label>
            <input
              id={emailId}
              type="email"
              autoComplete="username"
              className={`${styles.input} ${missingEmail ? styles.inputError : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={missingEmail || undefined}
              aria-describedby={error ? errorId : undefined}
            />
            {missingEmail && (
              <p className={styles.fieldError}>Ingresa tu correo.</p>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor={passwordId} className="dam-field-label">
              Contraseña
            </label>
            <input
              id={passwordId}
              type="password"
              autoComplete="current-password"
              className={`${styles.input} ${missingPassword ? styles.inputError : ''}`}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={missingPassword || undefined}
              aria-describedby={error ? errorId : undefined}
            />
            {missingPassword && (
              <p className={styles.fieldError}>Ingresa tu contraseña.</p>
            )}
          </div>

          {error && (
            <div
              id={errorId}
              className={styles.errorBanner}
              role="alert"
              aria-live="assertive"
            >
              {error}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
          >
            {submitting ? 'Ingresando…' : 'Ingresar'}
          </Button>
        </form>

        <section className={`${styles.demo} dam-inner`} aria-label="Cuentas de demostración">
          <p className="dam-field-label">Cuentas de demostración</p>
          <ul className={styles.demoList}>
            {demoAccounts.accounts.map((account) => (
              <li key={account.email}>
                <button
                  type="button"
                  className={styles.demoButton}
                  onClick={() => fillAccount(account.email)}
                >
                  <span className={`${styles.demoRole} dam-mono`}>
                    {ROLE_LABELS[account.role as UserRole]}
                  </span>
                  <span className={styles.demoName}>{account.fullName}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
