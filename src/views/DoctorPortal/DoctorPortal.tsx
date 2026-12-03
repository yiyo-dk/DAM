import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  cancelTherapy,
  confirmTherapy,
  fetchDoctorTherapies,
  fetchTherapyDetail,
  uploadTherapyAttachment,
  type DamApiError,
} from '../../api';
import {
  AttachmentList,
  AttachmentUploader,
} from '../../components/ui/AttachmentList';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import {
  EmptyState,
  ErrorBanner,
  LoadingSkeleton,
} from '../../components/ui/StateFeedback';
import { TherapyTimeline } from '../../components/ui/TherapyTimeline';
import { Toast, type ToastNotice } from '../../components/ui/Toast';
import {
  canCancelTherapy,
  canConfirmTherapy,
  canEditTherapy,
  canUploadAttachment,
} from '../../domain/therapyRules';
import {
  THERAPY_MODALITY_LABELS,
  type TherapyDetail,
  type TherapyPriority,
  type TherapySummary,
  type UserProfile,
} from '../../types/therapy';
import { formatDateTimeShort, formatIsoTimeRange } from '../../utils/date';
import styles from './DoctorPortal.module.css';
import { NewTherapyModal } from './NewTherapyModal';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';

export interface DoctorPortalProps {
  currentUser: UserProfile;
}

type StatusFilter =
  | 'TODAS'
  | 'POR_CONFIRMAR'
  | 'SOLICITADAS'
  | 'ACTIVAS'
  | 'CERRADAS';

const FILTER_LABELS: { id: StatusFilter; label: string }[] = [
  { id: 'TODAS', label: 'Todas' },
  { id: 'POR_CONFIRMAR', label: 'Por confirmar' },
  { id: 'SOLICITADAS', label: 'Solicitadas' },
  { id: 'ACTIVAS', label: 'Activas' },
  { id: 'CERRADAS', label: 'Cerradas' },
];

function matchesFilter(item: TherapySummary, filter: StatusFilter): boolean {
  switch (filter) {
    case 'TODAS':
      return true;
    case 'POR_CONFIRMAR':
      return item.status === 'FINALIZADA';
    case 'SOLICITADAS':
      return item.status === 'SOLICITADA';
    case 'ACTIVAS':
      return (
        item.status === 'ASIGNADA' ||
        item.status === 'EN_CAMINO' ||
        item.status === 'EN_CURSO'
      );
    case 'CERRADAS':
      return (
        item.status === 'CONFIRMADA' ||
        item.status === 'CANCELADA' ||
        item.status === 'RECHAZADA'
      );
  }
}

export function DoctorPortal({ currentUser }: DoctorPortalProps) {
  const [summaries, setSummaries] = useState<TherapySummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TherapyDetail | null>(null);

  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [listError, setListError] = useState<DamApiError | null>(null);
  const [detailError, setDetailError] = useState<DamApiError | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('TODAS');
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | TherapyPriority>(
    'ALL',
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<TherapyDetail | null>(null);

  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelTouched, setCancelTouched] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const [confirmComment, setConfirmComment] = useState('');
  const [confirmTouched, setConfirmTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const confirmTextareaRef = useRef<HTMLTextAreaElement>(null);
  const cancelTextareaRef = useRef<HTMLTextAreaElement>(null);
  const confirmFieldId = useId();
  const confirmErrId = useId();
  const cancelFieldId = useId();
  const cancelErrId = useId();

  const showToast = useCallback(
    (tone: ToastNotice['tone'], message: string, code?: string) => {
      setToast({ id: Date.now(), tone, message, code });
    },
    [],
  );

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const loadList = useCallback(
    async (preferredId?: string | null, silent = false) => {
      if (!silent) {
        setLoadingList(true);
      }
      setListError(null);

      const res = await fetchDoctorTherapies();
      if (!res.ok) {
        setListError(res.error);
        setLoadingList(false);
        return;
      }

      const items = res.data;
      setSummaries(items);
      setLoadingList(false);

      setSelectedId((prev) => {
        if (preferredId && items.some((i) => i.id === preferredId)) {
          return preferredId;
        }
        if (prev && items.some((i) => i.id === prev)) {
          return prev;
        }
        const pendingConfirm = items.find((i) => i.status === 'FINALIZADA');
        return pendingConfirm?.id ?? items[0]?.id ?? null;
      });
    },
    [],
  );

  const loadDetail = useCallback(async (therapyId: string, silent = false) => {
    if (!silent) {
      setLoadingDetail(true);
    }
    setDetailError(null);

    const res = await fetchTherapyDetail(therapyId);
    if (!res.ok) {
      if (silent) return;
      setDetailError(res.error);
      setDetail(null);
      setLoadingDetail(false);
      return;
    }

    setDetail(res.data);
    if (!silent) {
      setConfirmComment('');
      setConfirmTouched(false);
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList, currentUser.id]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const selectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useRealtimeRefresh(
    useCallback(() => {
      void loadList(null, true);
      if (selectedIdRef.current) {
        void loadDetail(selectedIdRef.current, true);
      }
    }, [loadList, loadDetail]),
  );

  const pendingConfirmCount = useMemo(
    () => summaries.filter((s) => s.status === 'FINALIZADA').length,
    [summaries],
  );

  const filteredSummaries = useMemo(
    () =>
      summaries.filter((item) => {
        if (!matchesFilter(item, statusFilter)) return false;
        if (priorityFilter !== 'ALL' && item.priority !== priorityFilter) {
          return false;
        }
        return true;
      }),
    [summaries, statusFilter, priorityFilter],
  );

  async function handleConfirmSubmit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setConfirmTouched(true);

    if (confirmComment.trim().length < 3) {
      confirmTextareaRef.current?.focus();
      return;
    }

    setConfirming(true);
    const res = await confirmTherapy({
      therapyId: detail.id,
      comment: confirmComment.trim(),
    });
    setConfirming(false);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    setDetail(res.data);
    showToast(
      'success',
      `Terapia de ${res.data.patientName} confirmada y cerrada.`,
      'CONFIRMADA',
    );
    void loadList(res.data.id);
  }

  async function handleCancelSubmit(event: FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setCancelTouched(true);

    if (cancelReason.trim().length < 3) {
      cancelTextareaRef.current?.focus();
      return;
    }

    setCancelling(true);
    const res = await cancelTherapy({
      therapyId: detail.id,
      reason: cancelReason.trim(),
    });
    setCancelling(false);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    setCancelModalOpen(false);
    setCancelReason('');
    setCancelTouched(false);
    setDetail(res.data);
    showToast(
      'success',
      `Solicitud de ${res.data.patientName} cancelada.`,
      'CANCELADA',
    );
    void loadList(res.data.id);
  }

  async function handleUploadAttachment(file: File) {
    if (!detail) return;
    setUploading(true);
    const res = await uploadTherapyAttachment({
      therapyId: detail.id,
      file,
    });
    setUploading(false);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    showToast('success', `Examen "${res.data.fileName}" adjuntado.`, 'EXAMEN');
    await loadDetail(detail.id);
    void loadList(detail.id);
  }

  const nurseFinalReport = useMemo(() => {
    if (!detail) return null;
    const finalEvents = detail.events.filter(
      (ev) => ev.toStatus === 'FINALIZADA' && ev.comment,
    );
    return finalEvents[finalEvents.length - 1] ?? null;
  }, [detail]);

  const confirmInvalid = confirmTouched && confirmComment.trim().length < 3;
  const cancelInvalid = cancelTouched && cancelReason.trim().length < 3;

  return (
    <div className={styles.page}>
      <header className={`${styles.headerCard} dam-surface`}>
        <div className={styles.headerText}>
          <p className="dam-field-label">Portal Clínico · Médico Tratante</p>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Mis Solicitudes de Diálisis</h1>
            {pendingConfirmCount > 0 && (
              <span className={`${styles.pendingChip} dam-mono`}>
                {pendingConfirmCount}{' '}
                {pendingConfirmCount === 1
                  ? 'por confirmar'
                  : 'por confirmar'}
              </span>
            )}
          </div>
          <p className={styles.subtitle}>
            {currentUser.institutionName ?? 'Institución asociada'} ·{' '}
            {currentUser.fullName}
          </p>
        </div>

        <Button
          variant="primary"
          size="lg"
          onClick={() => {
            setEditingTarget(null);
            setModalOpen(true);
          }}
        >
          + Nueva Solicitud
        </Button>
      </header>

      {listError && (
        <ErrorBanner
          code={listError.code}
          message={listError.message}
          onRetry={() => void loadList(selectedId)}
        />
      )}

      {loadingList ? (
        <section className={`${styles.loadingShell} dam-surface`}>
          <LoadingSkeleton rows={4} label="Cargando solicitudes médicas" />
        </section>
      ) : summaries.length === 0 ? (
        <section className={`${styles.emptyWrap} dam-surface`}>
          <EmptyState
            title="Tu institución aún no tiene solicitudes registradas"
            description="Crea una solicitud indicando la ventana horaria y adjunta los exámenes del paciente para que Coordinación DAM programe el equipo."
            action={
              <Button
                variant="primary"
                onClick={() => {
                  setEditingTarget(null);
                  setModalOpen(true);
                }}
              >
                + Crear primera solicitud
              </Button>
            }
          />
        </section>
      ) : (
        <div className={styles.masterDetail}>
          <aside
            className={`${styles.listPanel} dam-surface`}
            aria-label="Listado de solicitudes"
          >
            <div className={styles.filterHeader}>
              <div className={styles.filterChips} role="group" aria-label="Filtrar por estado">
                {FILTER_LABELS.map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      className={`${styles.filterChip} ${
                        active ? styles.filterChipActive : ''
                      }`}
                      aria-pressed={active}
                      onClick={() => setStatusFilter(tab.id)}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className={styles.priorityFilterRow}>
                <label
                  htmlFor="doctor-priority-filter"
                  className="dam-field-label"
                >
                  Prioridad
                </label>
                <select
                  id="doctor-priority-filter"
                  className={`${styles.prioritySelect} dam-mono`}
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(
                      e.target.value as 'ALL' | TherapyPriority,
                    )
                  }
                >
                  <option value="ALL">Todas</option>
                  <option value="URGENTE">URGENTE</option>
                  <option value="ALTA">ALTA</option>
                  <option value="NORMAL">NORMAL</option>
                </select>
              </div>
            </div>

            {filteredSummaries.length === 0 ? (
              <div className={styles.innerEmpty}>
                <EmptyState
                  title="Sin coincidencias"
                  description="No hay solicitudes que coincidan con el filtro seleccionado."
                />
              </div>
            ) : (
              <ul className={styles.therapyList}>
                {filteredSummaries.map((item) => {
                  const isSelected = item.id === selectedId;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`${styles.listCard} ${
                          styles[`stripe_${item.priority}`]
                        } ${isSelected ? styles.listCardSelected : ''}`}
                        aria-current={isSelected ? 'true' : undefined}
                        onClick={() => setSelectedId(item.id)}
                      >
                        <div className={styles.listCardTop}>
                          <span className={styles.patientName}>
                            {item.patientName}
                          </span>
                          <StatusBadge status={item.status} />
                        </div>

                        <div className={styles.listCardMeta}>
                          <span className={`${styles.refText} dam-mono`}>
                            {item.patientRef}
                          </span>
                          <PriorityBadge priority={item.priority} />
                        </div>

                        <div className={`${styles.listCardBottom} dam-mono`}>
                          <span>
                            {item.scheduledStart && item.scheduledEnd
                              ? `Prog: ${formatIsoTimeRange(
                                  item.scheduledStart,
                                  item.scheduledEnd,
                                )}`
                              : `Ventana: ${formatIsoTimeRange(
                                  item.windowStart,
                                  item.windowEnd,
                                )}`}
                          </span>
                          <span>
                            {item.attachmentCount}{' '}
                            {item.attachmentCount === 1 ? 'examen' : 'exámenes'}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          <section
            className={`${styles.detailPanel} dam-surface`}
            aria-label="Detalle de la solicitud"
          >
            {loadingDetail ? (
              <LoadingSkeleton rows={5} label="Cargando detalle de terapia" />
            ) : detailError ? (
              <ErrorBanner
                code={detailError.code}
                message={detailError.message}
                onRetry={() => {
                  if (selectedId) void loadDetail(selectedId);
                }}
              />
            ) : !detail ? (
              <EmptyState
                title="Selecciona una solicitud"
                description="Elige una orden de la columna izquierda para revisar su avance, exámenes y bitácora."
              />
            ) : (
              <div className={styles.detailContent}>
                <div className={styles.detailHeader}>
                  <div className={styles.detailTitleGroup}>
                    <div className={styles.detailBadges}>
                      <StatusBadge status={detail.status} />
                      <PriorityBadge priority={detail.priority} />
                      <span className={`${styles.orderCode} dam-mono`}>
                        #{detail.id.slice(0, 8).toUpperCase()}
                      </span>
                    </div>
                    <h2 className={styles.detailPatient}>
                      {detail.patientName}
                    </h2>
                    <p className={styles.detailSubtitle}>
                      <span className="dam-mono">{detail.patientRef}</span> ·{' '}
                      {THERAPY_MODALITY_LABELS[detail.modality]} · Duración{' '}
                      <span className="dam-mono">{detail.durationHours} h</span>
                    </p>
                  </div>

                  <div className={styles.detailActions}>
                    {canEditTherapy(currentUser, detail) && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setEditingTarget(detail);
                          setModalOpen(true);
                        }}
                      >
                        Editar orden
                      </Button>
                    )}
                    {canCancelTherapy(currentUser, detail) && (
                      <Button
                        variant="danger"
                        onClick={() => {
                          setCancelReason('');
                          setCancelTouched(false);
                          setCancelModalOpen(true);
                        }}
                      >
                        Cancelar solicitud
                      </Button>
                    )}
                  </div>
                </div>

                {canConfirmTherapy(currentUser, detail) && (
                  <section
                    className={styles.confirmBox}
                    aria-label="Confirmar término de terapia"
                  >
                    <div className={styles.confirmHeader}>
                      <p className="dam-field-label">
                        Acción requerida · Terapia finalizada por enfermería
                      </p>
                      <h3 className={styles.confirmTitle}>
                        Validar realización y cerrar orden clínica
                      </h3>
                    </div>

                    {nurseFinalReport && (
                      <div className={styles.nurseReportBox}>
                        <p className="dam-field-label">
                          Reporte final de {nurseFinalReport.actorName} (
                          {formatDateTimeShort(nurseFinalReport.createdAt)})
                        </p>
                        <p className={styles.nurseReportBody}>
                          {nurseFinalReport.comment}
                        </p>
                      </div>
                    )}

                    <form
                      className={styles.confirmForm}
                      onSubmit={(e) => void handleConfirmSubmit(e)}
                      noValidate
                    >
                      <label
                        htmlFor={confirmFieldId}
                        className="dam-field-label"
                      >
                        Comentarios de conformidad / cierre médico *
                      </label>
                      <textarea
                        ref={confirmTextareaRef}
                        id={confirmFieldId}
                        rows={3}
                        className={styles.textarea}
                        placeholder="Ej. Terapia verificada en ficha clínica. Paciente estable post-procedimiento."
                        value={confirmComment}
                        onChange={(e) => setConfirmComment(e.target.value)}
                        onBlur={() => setConfirmTouched(true)}
                        aria-invalid={confirmInvalid ? 'true' : 'false'}
                        aria-describedby={
                          confirmInvalid ? confirmErrId : undefined
                        }
                      />
                      {confirmInvalid && (
                        <p
                          id={confirmErrId}
                          className={styles.errorText}
                          role="alert"
                        >
                          Ingresa un comentario de cierre médico para confirmar la
                          terapia.
                        </p>
                      )}
                      <div className={styles.confirmFooter}>
                        <Button
                          type="submit"
                          variant="confirm"
                          size="lg"
                          loading={confirming}
                        >
                          {confirming
                            ? 'Confirmando…'
                            : 'Confirmar terapia realizada'}
                        </Button>
                      </div>
                    </form>
                  </section>
                )}

                {detail.status === 'CONFIRMADA' && detail.closingComment && (
                  <section className={styles.closedBanner}>
                    <p className="dam-field-label">
                      Orden cerrada e inmutable · Confirmación médica
                    </p>
                    <p className={styles.closedComment}>
                      {detail.closingComment}
                    </p>
                  </section>
                )}

                <div className={`${styles.metaGrid} dam-inner`}>
                  <div className={styles.metaCell}>
                    <span className="dam-field-label">Ventana solicitada</span>
                    <span className={`${styles.metaValue} dam-mono`}>
                      {formatDateTimeShort(detail.windowStart)} →{' '}
                      {formatDateTimeShort(detail.windowEnd)}
                    </span>
                  </div>

                  <div className={styles.metaCell}>
                    <span className="dam-field-label">Bloque programado</span>
                    <span className={`${styles.metaValue} dam-mono`}>
                      {detail.scheduledStart && detail.scheduledEnd
                        ? formatIsoTimeRange(
                            detail.scheduledStart,
                            detail.scheduledEnd,
                          )
                        : 'Pendiente de despacho'}
                    </span>
                  </div>

                  <div className={styles.metaCell}>
                    <span className="dam-field-label">Enfermero/a DAM</span>
                    <span className={styles.metaValue}>
                      {detail.nurseName ?? 'Por asignar'}
                    </span>
                  </div>

                  <div className={styles.metaCell}>
                    <span className="dam-field-label">Equipo asignado</span>
                    <span className={`${styles.metaValue} dam-mono`}>
                      {detail.machineCode ?? 'Por asignar'}
                    </span>
                  </div>
                </div>

                <section className={styles.sectionBlock}>
                  <h3 className="dam-field-label">Indicaciones clínicas</h3>
                  <p className={styles.clinicalText}>
                    {detail.clinicalNotes || 'Sin observaciones adicionales.'}
                  </p>
                </section>

                <section className={styles.sectionBlock}>
                  <h3 className={styles.sectionTitle}>Exámenes adjuntos</h3>
                  <AttachmentList
                    attachments={detail.attachments}
                    onError={(msg) => showToast('error', msg)}
                  />
                  <AttachmentUploader
                    onUploadFile={handleUploadAttachment}
                    uploading={uploading}
                    disabled={!canUploadAttachment(currentUser, detail)}
                    disabledReason={
                      detail.status === 'EN_CAMINO' ||
                      detail.status === 'EN_CURSO'
                        ? 'La carga de exámenes de solicitud se bloquea una vez que el equipo inicia el traslado o procedimiento.'
                        : 'No es posible adjuntar nuevos exámenes en el estado actual de esta orden.'
                    }
                  />
                </section>

                <section className={styles.sectionBlock}>
                  <h3 className={styles.sectionTitle}>
                    Trazabilidad y bitácora
                  </h3>
                  <TherapyTimeline events={detail.events} />
                </section>
              </div>
            )}
          </section>
        </div>
      )}

      <NewTherapyModal
        open={modalOpen}
        editingTherapy={editingTarget}
        onClose={() => {
          setModalOpen(false);
          setEditingTarget(null);
        }}
        onSaved={(saved, warnings) => {
          setModalOpen(false);
          setEditingTarget(null);
          setSelectedId(saved.id);
          setDetail(saved);
          void loadList(saved.id);
          if (warnings && warnings.length > 0) {
            showToast(
              'error',
              `Orden guardada, pero hubo problemas con adjuntos: ${warnings.join(' | ')}`,
            );
          } else {
            showToast(
              'success',
              editingTarget
                ? `Orden de ${saved.patientName} actualizada.`
                : `Solicitud de ${saved.patientName} enviada a Coordinación DAM.`,
              saved.status,
            );
          }
        }}
      />

      <Modal
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Cancelar solicitud de terapia"
        subtitle={
          detail
            ? `${detail.patientName} · ${detail.patientRef}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCancelModalOpen(false)}
              disabled={cancelling}
            >
              Volver
            </Button>
            <Button
              type="submit"
              form="doctor-cancel-form"
              variant="danger"
              loading={cancelling}
            >
              {cancelling ? 'Cancelando…' : 'Confirmar cancelación'}
            </Button>
          </>
        }
      >
        <form
          id="doctor-cancel-form"
          className={styles.cancelForm}
          onSubmit={(e) => void handleCancelSubmit(e)}
          noValidate
        >
          <p className={styles.cancelWarning}>
            Si la terapia ya tenía un enfermero y máquina asignados, ambos
            recursos serán liberados inmediatamente para otras clínicas.
          </p>
          <label htmlFor={cancelFieldId} className="dam-field-label">
            Motivo de cancelación *
          </label>
          <textarea
            ref={cancelTextareaRef}
            id={cancelFieldId}
            rows={3}
            className={styles.textarea}
            placeholder="Ej. Paciente recuperó diuresis espontánea / traslado a otra unidad."
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            onBlur={() => setCancelTouched(true)}
            aria-invalid={cancelInvalid ? 'true' : 'false'}
            aria-describedby={cancelInvalid ? cancelErrId : undefined}
          />
          {cancelInvalid && (
            <p id={cancelErrId} className={styles.errorText} role="alert">
              Debes ingresar el motivo de cancelación.
            </p>
          )}
        </form>
      </Modal>

      <Toast notice={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
