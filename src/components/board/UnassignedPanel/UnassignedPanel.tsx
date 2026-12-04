import { useDraggable } from '@dnd-kit/core';
import type { KeyboardEvent } from 'react';
import type { ActiveDragItem, UnassignedTherapy } from '../../../types/board';
import { UnassignedTherapyCard } from '../../ui/TherapyCard';
import styles from './UnassignedPanel.module.css';

export interface UnassignedPanelProps {
  items: UnassignedTherapy[];
  rejectedTherapyId?: string | null;
  onKeyboardAssign?: (item: ActiveDragItem) => void;
}

interface DraggableUnassignedItemProps {
  item: UnassignedTherapy;
  isRejected: boolean;
  onKeyboardAssign?: (item: ActiveDragItem) => void;
}

function DraggableUnassignedItem({
  item,
  isRejected,
  onKeyboardAssign,
}: DraggableUnassignedItemProps) {
  const dragData: ActiveDragItem = { kind: 'unassigned', therapy: item };
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `unassigned:${item.id}`,
    data: dragData,
  });

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onKeyboardAssign?.(dragData);
    }
  }

  return (
    <li ref={setNodeRef} className={styles.listItem}>
      <UnassignedTherapyCard
        therapy={item}
        isDragging={isDragging}
        isRejected={isRejected}
        {...listeners}
        {...attributes}
        tabIndex={0}
        onClick={() => onKeyboardAssign?.(dragData)}
        onKeyDown={handleKeyDown}
        aria-label={`${item.patientName}, ${item.location}, ${item.durationHours} horas, ${
          item.priority === 'URGENTE' ? 'Urgente' : 'Pendiente'
        }. Arrastra al calendario o haz clic / presiona Enter para asignar fecha y hora.`}
      />
    </li>
  );
}

export function UnassignedPanel({
  items,
  rejectedTherapyId,
  onKeyboardAssign,
}: UnassignedPanelProps) {
  return (
    <aside
      className={`${styles.panel} dam-panel`}
      aria-labelledby="unassigned-panel-title"
    >
      <header className={styles.header}>
        <h2 id="unassigned-panel-title" className={styles.title}>
          Por asignar
        </h2>
        <span
          className={styles.count}
          aria-label={`${items.length} solicitudes por asignar`}
        >
          {items.length}
        </span>
      </header>

      <div className={styles.body}>
        {items.length === 0 ? (
          <div className={styles.empty}>
            <p className={styles.emptyTitle}>Sin solicitudes pendientes</p>
            <p className={styles.emptyHint}>
              Todas las terapias han sido asignadas en el calendario.
            </p>
          </div>
        ) : (
          <ul className={styles.list} aria-label="Solicitudes por asignar">
            {items.map((item) => (
              <DraggableUnassignedItem
                key={item.id}
                item={item}
                isRejected={rejectedTherapyId === item.id}
                onKeyboardAssign={onKeyboardAssign}
              />
            ))}
          </ul>
        )}
      </div>
    </aside>
  );
}
