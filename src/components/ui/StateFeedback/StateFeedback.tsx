import type { ReactNode } from 'react';
import { Button } from '../Button';
import styles from './StateFeedback.module.css';

export interface LoadingSkeletonProps {
  rows?: number;
  label?: string;
}

export function LoadingSkeleton({
  rows = 3,
  label = 'Cargando información',
}: LoadingSkeletonProps) {
  return (
    <div
      className={styles.skeletonWrap}
      aria-busy="true"
      aria-label={label}
      role="status"
    >
      <div className={`${styles.skeletonBar} ${styles.skeletonTitle}`} />
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className={`${styles.skeletonBar} ${styles.skeletonCard}`}
        />
      ))}
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className={styles.emptyBox}>
      <h2 className={styles.emptyTitle}>{title}</h2>
      <p className={styles.emptyDesc}>{description}</p>
      {action && <div className={styles.emptyAction}>{action}</div>}
    </div>
  );
}

export interface ErrorBannerProps {
  code?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ code, message, onRetry }: ErrorBannerProps) {
  return (
    <div className={styles.errorBanner} role="alert">
      <div className={styles.errorContent}>
        {code && <span className={`${styles.errorCode} dam-mono`}>{code}</span>}
        <p className={styles.errorMsg}>{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
