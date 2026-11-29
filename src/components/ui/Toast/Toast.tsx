import styles from './Toast.module.css';

export interface ToastNotice {
  id: number;
  tone: 'success' | 'error';
  code?: string;
  message: string;
}

export interface ToastProps {
  notice: ToastNotice | null;
  onDismiss: () => void;
}

export function Toast({ notice, onDismiss }: ToastProps) {
  if (!notice) return null;

  const isError = notice.tone === 'error';

  return (
    <div
      className={styles.toastRegion}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
    >
      <div
        className={`${styles.toast} ${
          isError ? styles.toastError : styles.toastSuccess
        }`}
      >
        <div className={styles.content}>
          {notice.code && (
            <span className={`${styles.codeBadge} dam-mono`}>
              {notice.code}
            </span>
          )}
          <p className={styles.message}>{notice.message}</p>
        </div>
        <button
          type="button"
          className={styles.closeBtn}
          onClick={onDismiss}
          aria-label="Cerrar notificación"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
