import type { ReactNode } from 'react';
import {
  THERAPY_PRIORITY_LABELS,
  THERAPY_STATUS_LABELS,
} from '../../../domain/therapyRules';
import type { TherapyPriority, TherapyStatus } from '../../../types/therapy';
import styles from './Badge.module.css';

export interface BadgeProps {
  children: ReactNode;
  className?: string;
}

export function Badge({ children, className = '' }: BadgeProps) {
  return (
    <span className={`${styles.badge} dam-mono ${className}`}>{children}</span>
  );
}

export interface StatusBadgeProps {
  status: TherapyStatus;
  className?: string;
}

export function StatusBadge({ status, className = '' }: StatusBadgeProps) {
  const showDot = status === 'EN_CAMINO' || status === 'EN_CURSO';

  return (
    <span
      className={`${styles.badge} ${styles[`status_${status}`]} dam-mono ${className}`}
    >
      {showDot && (
        <span
          className={`${styles.pulseDot} ${
            status === 'EN_CURSO' ? styles.pulseDotActive : ''
          }`}
          aria-hidden="true"
        />
      )}
      {THERAPY_STATUS_LABELS[status]}
    </span>
  );
}

export interface PriorityBadgeProps {
  priority: TherapyPriority;
  className?: string;
}

export function PriorityBadge({ priority, className = '' }: PriorityBadgeProps) {
  return (
    <span
      className={`${styles.badge} ${styles[`priority_${priority}`]} dam-mono ${className}`}
    >
      {THERAPY_PRIORITY_LABELS[priority]}
    </span>
  );
}
