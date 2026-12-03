import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  assignTherapy,
  createDamError,
  fetchBoardData,
  type DamApiError,
} from '../../api';
import {
  CALENDAR_END_HOUR,
  CALENDAR_HOUR_COL_WIDTH,
  CALENDAR_START_HOUR,
  CALENDAR_TIMELINE_PAD_X,
  CalendarPanel,
} from '../../components/board/CalendarPanel';
import { ContextAssignModal } from '../../components/board/ContextAssignModal';
import { UnassignedPanel } from '../../components/board/UnassignedPanel';
import {
  ScheduledTherapyCard,
  UnassignedTherapyCard,
} from '../../components/ui/TherapyCard';
import { Toast, type ToastNotice } from '../../components/ui/Toast';
import type {
  ActiveDragItem,
  BoardEmployee,
  BoardMachine,
  DropPreviewState,
  ScheduledTherapy,
  UnassignedTherapy,
} from '../../types/board';
import { decimalHourToDate, formatTherapyTimeRange } from '../../utils/date';
import { evaluateSlotAvailability } from '../../utils/slotValidation';
import styles from './InteractiveBoard.module.css';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';

const boardCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  if (pointerCollisions.length > 0) {
    return pointerCollisions;
  }
  return rectIntersection(args);
};

function getItemDuration(item: ActiveDragItem): number {
  return item.kind === 'unassigned'
    ? item.therapy.durationHours
    : item.therapy.endHour - item.therapy.startHour;
}

export function InteractiveBoard() {
  const [unassignedTherapies, setUnassignedTherapies] = useState<
    UnassignedTherapy[]
  >([]);
  const [scheduledTherapies, setScheduledTherapies] = useState<
    ScheduledTherapy[]
  >([]);
  const [employees, setEmployees] = useState<BoardEmployee[]>([]);
  const [machines, setMachines] = useState<BoardMachine[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<DamApiError | null>(null);

  const [systemNow, setSystemNow] = useState<Date>(() => new Date());
  const [activeDrag, setActiveDrag] = useState<ActiveDragItem | null>(null);
  const [dropPreview, setDropPreview] = useState<DropPreviewState | null>(null);
  const [modalTarget, setModalTarget] = useState<ActiveDragItem | null>(null);
  const [rejectedTherapyId, setRejectedTherapyId] = useState<string | null>(
    null,
  );
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const rowsAreaRef = useRef<HTMLDivElement>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 180, tolerance: 8 },
    }),
  );

  const loadBoard = useCallback(async (showSkeleton = true) => {
    if (showSkeleton) {
      setLoading(true);
    }
    setLoadError(null);

    const result = await fetchBoardData();
    if (!result.ok) {
      setLoadError(result.error);
      setLoading(false);
      return;
    }

    setEmployees(result.data.employees);
    setMachines(result.data.machines);
    setUnassignedTherapies(result.data.unassignedTherapies);
    setScheduledTherapies(result.data.scheduledTherapies);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadBoard(true);
  }, [loadBoard]);

  useRealtimeRefresh(
    useCallback(() => {
      void loadBoard(false);
    }, [loadBoard]),
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSystemNow(new Date());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      setToast(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const currentDecimalHour =
    systemNow.getHours() + systemNow.getMinutes() / 60;

  const showToast = useCallback(
    (
      tone: ToastNotice['tone'],
      message: string,
      code?: ToastNotice['code'],
    ) => {
      setToast({ id: Date.now(), tone, message, code });
    },
    [],
  );

  const triggerRejectFeedback = useCallback((therapyId: string) => {
    setRejectedTherapyId(therapyId);
    window.setTimeout(() => {
      setRejectedTherapyId((prev) => (prev === therapyId ? null : prev));
    }, 360);
  }, []);

  function computePreviewFromEvent(
    event: DragMoveEvent,
  ): DropPreviewState | null {
    const dragItem = event.active.data.current as ActiveDragItem | undefined;
    const overId = event.over ? String(event.over.id) : '';
    if (!dragItem || !overId.startsWith('nurse-row:')) {
      return null;
    }

    const nurseId = event.over?.data.current?.nurseId as string | undefined;
    const rowsRect = rowsAreaRef.current?.getBoundingClientRect();
    const translated = event.active.rect.current.translated;
    if (!nurseId || !rowsRect || !translated) {
      return null;
    }

    const durationHours = getItemDuration(dragItem);
    const relativeX = translated.left - rowsRect.left;
    const rawStartHour =
      CALENDAR_START_HOUR +
      (relativeX - CALENDAR_TIMELINE_PAD_X) / CALENDAR_HOUR_COL_WIDTH;
    const snappedStart = Math.round(rawStartHour * 2) / 2;
    const startHour = Math.max(
      CALENDAR_START_HOUR,
      Math.min(CALENDAR_END_HOUR - durationHours, snappedStart),
    );
    const endHour = startHour + durationHours;

    const validation = evaluateSlotAvailability({
      therapyId: dragItem.therapy.id,
      nurseId,
      startHour,
      endHour,
      currentDecimalHour,
      scheduledTherapies,
      machines,
    });

    const preferredExistingMachine =
      dragItem.kind === 'scheduled'
        ? validation.availableMachines.find(
            (m) => m.id === dragItem.therapy.machineId,
          )
        : undefined;

    return {
      nurseId,
      startHour,
      endHour,
      valid: validation.valid,
      machine: preferredExistingMachine ?? validation.recommendedMachine,
      conflictReason: validation.conflictReason,
    };
  }

  function handleDragStart(event: DragStartEvent) {
    const dragItem = event.active.data.current as ActiveDragItem | undefined;
    if (!dragItem) return;
    setActiveDrag(dragItem);
    setDropPreview(null);
  }

  function handleDragMove(event: DragMoveEvent) {
    setDropPreview(computePreviewFromEvent(event));
  }

  function handleDragCancel() {
    setActiveDrag(null);
    setDropPreview(null);
  }

  async function executeAssignment(params: {
    sourceItem: ActiveDragItem;
    nurseId: string;
    startHour: number;
    explicitMachineId?: string;
  }) {
    const { sourceItem, nurseId, startHour, explicitMachineId } = params;
    const durationHours = getItemDuration(sourceItem);
    const endHour = startHour + durationHours;
    const therapyId = sourceItem.therapy.id;

    const prevUnassigned = unassignedTherapies;
    const prevScheduled = scheduledTherapies;

    const validation = evaluateSlotAvailability({
      therapyId,
      nurseId,
      startHour,
      endHour,
      currentDecimalHour,
      scheduledTherapies: prevScheduled,
      machines,
      preferredMachineId: explicitMachineId,
    });

    if (!validation.valid && validation.conflictCode) {
      const err = createDamError(validation.conflictCode);
      triggerRejectFeedback(therapyId);
      showToast('error', err.message, err.code);
      return;
    }

    const preferredExisting =
      !explicitMachineId && sourceItem.kind === 'scheduled'
        ? validation.availableMachines.find(
            (m) => m.id === sourceItem.therapy.machineId,
          )
        : undefined;

    const selectedMachine = explicitMachineId
      ? machines.find((m) => m.id === explicitMachineId)
      : (preferredExisting ?? validation.recommendedMachine);

    if (!selectedMachine) {
      const err = createDamError('DAM_MACHINE_UNAVAILABLE');
      triggerRejectFeedback(therapyId);
      showToast('error', err.message, err.code);
      return;
    }

    const nurse = employees.find((emp) => emp.id === nurseId);

    // Actualización optimista inmediata
    const optimisticCard: ScheduledTherapy = {
      id: therapyId,
      patientName: sourceItem.therapy.patientName,
      location: sourceItem.therapy.location,
      nurseId,
      machineId: selectedMachine.id,
      machineName: selectedMachine.name,
      startHour,
      endHour,
      status: 'ASIGNADA',
      priority: sourceItem.therapy.priority,
      version: sourceItem.therapy.version,
    };

    if (sourceItem.kind === 'unassigned') {
      setUnassignedTherapies((curr) =>
        curr.filter((item) => item.id !== therapyId),
      );
      setScheduledTherapies((curr) => [...curr, optimisticCard]);
    } else {
      setScheduledTherapies((curr) =>
        curr.map((item) => (item.id === therapyId ? optimisticCard : item)),
      );
    }

    const baseDate = new Date();
    const result = await assignTherapy({
      therapyId,
      nurseId,
      machineId: selectedMachine.id,
      scheduledStart: decimalHourToDate(baseDate, startHour),
      scheduledEnd: decimalHourToDate(baseDate, endHour),
      expectedVersion: sourceItem.therapy.version,
    });

    if (!result.ok) {
      setUnassignedTherapies(prevUnassigned);
      setScheduledTherapies(prevScheduled);
      triggerRejectFeedback(therapyId);
      showToast('error', result.error.message, result.error.code);

      if (result.error.shouldRefreshBoard) {
        void loadBoard(false);
      }
      return;
    }

    setScheduledTherapies((curr) =>
      curr.map((item) =>
        item.id === therapyId ? { ...item, version: result.data.version } : item,
      ),
    );

    showToast(
      'success',
      `${sourceItem.therapy.patientName} asignado/a a ${
        nurse?.fullName ?? 'enfermero'
      } (${formatTherapyTimeRange(startHour, endHour)} · ${
        selectedMachine.name
      }).`,
      'ASIGNADA',
    );
  }

  function handleDragEnd(event: DragEndEvent) {
    const finalPreview = computePreviewFromEvent(event) ?? dropPreview;
    const dragItem = activeDrag;

    setActiveDrag(null);
    setDropPreview(null);

    if (!dragItem || !finalPreview) {
      return;
    }

    if (
      dragItem.kind === 'scheduled' &&
      dragItem.therapy.nurseId === finalPreview.nurseId &&
      dragItem.therapy.startHour === finalPreview.startHour
    ) {
      return;
    }

    void executeAssignment({
      sourceItem: dragItem,
      nurseId: finalPreview.nurseId,
      startHour: finalPreview.startHour,
      explicitMachineId: finalPreview.machine?.id,
    });
  }

  const overlayDuration = activeDrag ? getItemDuration(activeDrag) : 2;
  const overlayWidthPx =
    activeDrag?.kind === 'scheduled' || dropPreview !== null
      ? overlayDuration * CALENDAR_HOUR_COL_WIDTH
      : 236;

  return (
    <div className={styles.wrapper}>
      <h1 className="sr-only">Tablero interactivo de despacho</h1>

      {loadError && (
        <div className={styles.errorBanner} role="alert">
          <div className={styles.errorInfo}>
            <span className={`${styles.errorCode} dam-mono`}>
              {loadError.code}
            </span>
            <p className={styles.errorMessage}>{loadError.message}</p>
          </div>
          <button
            type="button"
            className={styles.retryBtn}
            onClick={() => void loadBoard(true)}
          >
            Reintentar
          </button>
        </div>
      )}

      {loading ? (
        <div
          className={styles.board}
          aria-busy="true"
          aria-label="Cargando tablero de despacho"
        >
          <div className={`${styles.skeletonSidebar} dam-panel`}>
            <div className={`${styles.skeletonBlock} ${styles.skeletonTitle}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonCard}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonCard}`} />
          </div>
          <div className={`${styles.skeletonCalendar} dam-panel`}>
            <div className={`${styles.skeletonBlock} ${styles.skeletonTitle}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonRow}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonRow}`} />
            <div className={`${styles.skeletonBlock} ${styles.skeletonRow}`} />
          </div>
        </div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={boardCollisionDetection}
          onDragStart={handleDragStart}
          onDragMove={handleDragMove}
          onDragEnd={handleDragEnd}
          onDragCancel={handleDragCancel}
        >
          <div className={styles.board}>
            <UnassignedPanel
              items={unassignedTherapies}
              rejectedTherapyId={rejectedTherapyId}
              onKeyboardAssign={setModalTarget}
            />
            <CalendarPanel
              employees={employees}
              scheduledTherapies={scheduledTherapies}
              dropPreview={dropPreview}
              rejectedTherapyId={rejectedTherapyId}
              rowsAreaRef={rowsAreaRef}
              onKeyboardReassign={setModalTarget}
            />
          </div>

          <DragOverlay dropAnimation={null}>
            {activeDrag ? (
              <div
                className={`${styles.overlayWrapper} ${
                  activeDrag.kind === 'scheduled' ? styles.overlayScheduled : ''
                }`}
                style={{ width: `${overlayWidthPx}px` }}
              >
                {activeDrag.kind === 'unassigned' ? (
                  <UnassignedTherapyCard
                    therapy={activeDrag.therapy}
                    timeOverrideLabel={
                      dropPreview
                        ? formatTherapyTimeRange(
                            dropPreview.startHour,
                            dropPreview.endHour,
                          )
                        : undefined
                    }
                    isOverlay
                  />
                ) : (
                  <ScheduledTherapyCard
                    therapy={activeDrag.therapy}
                    isOverlay
                  />
                )}
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <ContextAssignModal
        target={modalTarget}
        employees={employees}
        machines={machines}
        scheduledTherapies={scheduledTherapies}
        startHourMin={CALENDAR_START_HOUR}
        endHourMax={CALENDAR_END_HOUR}
        currentDecimalHour={currentDecimalHour}
        onClose={() => setModalTarget(null)}
        onConfirm={({ nurseId, machineId, startHour }) => {
          const currentTarget = modalTarget;
          setModalTarget(null);
          if (!currentTarget) return;
          void executeAssignment({
            sourceItem: currentTarget,
            nurseId,
            startHour,
            explicitMachineId: machineId,
          });
        }}
      />

      <Toast notice={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
