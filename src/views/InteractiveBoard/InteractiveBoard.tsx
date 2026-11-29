import { useState } from 'react';
import { CalendarPanel } from '../../components/board/CalendarPanel';
import { UnassignedPanel } from '../../components/board/UnassignedPanel';
import { MOCK_EMPLOYEES } from '../../data/mockEmployees';
import type { BoardEmployee, UnassignedTherapy } from '../../types/board';
import styles from './InteractiveBoard.module.css';

export function InteractiveBoard() {
  const [unassignedTherapies] = useState<UnassignedTherapy[]>([]);
  const [employees] = useState<BoardEmployee[]>(MOCK_EMPLOYEES);

  return (
    <div className={styles.board}>
      <h1 className="sr-only">Tablero interactivo de despacho</h1>
      <UnassignedPanel items={unassignedTherapies} />
      <CalendarPanel employees={employees} />
    </div>
  );
}
