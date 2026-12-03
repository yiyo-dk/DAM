import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  addTherapyComment,
  advanceTherapy,
  fetchNurseTherapies,
  type DamApiError,
} from '../../api';
import { AttachmentList } from '../../components/ui/AttachmentList';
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
  canAddNurseComment,
  canAdvanceTherapy,
  getNextNurseStatus,
} from '../../domain/therapyRules';
import {
  THERAPY_MODALITY_LABELS,
  type TherapyDetail,
  type UserProfile,
} from '../../types/therapy';
import { formatIsoTimeRange } from '../../utils/date';
import styles from './NursePanel.module.css';
import { useRealtimeRefresh } from '../../hooks/useRealtimeRefresh';

export interface NursePanelProps {
  currentUser: UserProfile;
}

type NurseTab = 'ACTIVAS' | 'HISTORIAL';

const ACTIVE_ORDER: Record<string, number> = {
  EN_CURSO: 0,
  EN_CAMINO: 1,
  ASIGNADA: 2,
};

function isNurseActive(item: TherapyDetail): boolean {
  return (
    item.status === 'ASIGNADA' ||
    item.status === 'EN_CAMINO' ||
    item.status === 'EN_CURSO'
  );
}

function getAdvanceButtonConfig(status: TherapyDetail['status']): {
  label: string;
  variant: 'primary' | 'confirm';
} | null {
  switch (status) {
    case 'ASIGNADA':
      return { label: 'Iniciar traslado (En camino)', variant: 'primary' };
    case 'EN_CAMINO':
      return { label: 'Iniciar diálisis (En curso)', variant: 'confirm' };
    case 'EN_CURSO':
      return { label: 'Finalizar terapia', variant: 'confirm' };
    default:
      return null;
  }
}

export function NursePanel({ currentUser }: NursePanelProps) {
  const [therapies, setTherapies] = useState<TherapyDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<DamApiError | null>(null);
  const [activeTab, setActiveTab] = useState<NurseTab>('ACTIVAS');

  const [advancingId, setAdvancingId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>(
    {},
  );
  const [commentSubmittingId, setCommentSubmittingId] = useState<string | null>(
    null,
  );

  const [finalizeTarget, setFinalizeTarget] = useState<TherapyDetail | null>(
    null,
  );
  const [finalizeReport, setFinalizeReport] = useState('');
  const [finalizeTouched, setFinalizeTouched] = useState(false);

  const [toast, setToast] = useState<ToastNotice | null>(null);

  const finalizeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const finalizeFieldId = useId();
  const finalizeErrId = useId();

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

  const loadTherapies = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError(null);

    const res = await fetchNurseTherapies();
    if (!res.ok) {
      setLoadError(res.error);
      setLoading(false);
      return;
    }

    setTherapies(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadTherapies();
  }, [loadTherapies, currentUser.id]);

  useRealtimeRefresh(
    useCallback(() => {
      void loadTherapies(true);
    }, [loadTherapies]),
  );

  const { activeItems, historyItems } = useMemo(() => {
    const active = therapies
      .filter(isNurseActive)
      .sort((a, b) => {
        const rankDiff =
          (ACTIVE_ORDER[a.status] ?? 9) - (ACTIVE_ORDER[b.status] ?? 9);
        if (rankDiff !== 0) return rankDiff;
        return (a.scheduledStart ?? '').localeCompare(b.scheduledStart ?? '');
      });

    const history = therapies
      .filter((item) => !isNurseActive(item))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return { activeItems: active, historyItems: history };
  }, [therapies]);

  const visibleItems = activeTab === 'ACTIVAS' ? activeItems : historyItems;

  function updateLocalTherapy(updated: TherapyDetail) {
    setTherapies((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item)),
    );
  }

  async function handleAdvanceClick(therapy: TherapyDetail) {
    const next = getNextNurseStatus(therapy.status);
    if (!next) return;

    if (next === 'FINALIZADA') {
      setFinalizeTarget(therapy);
      setFinalizeReport('');
      setFinalizeTouched(false);
      return;
    }

    setAdvancingId(therapy.id);
    const res = await advanceTherapy({ therapyId: therapy.id });
    setAdvancingId(null);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    updateLocalTherapy(res.data);
    showToast(
      'success',
      next === 'EN_CAMINO'
        ? `Traslado iniciado para ${res.data.patientName}.`
        : `Terapia de ${res.data.patientName} iniciada.`,
      next,
    );
  }

  async function handleFinalizeSubmit(event: FormEvent) {
    event.preventDefault();
    if (!finalizeTarget) return;
    setFinalizeTouched(true);

    if (finalizeReport.trim().length < 5) {
      finalizeTextareaRef.current?.focus();
      return;
    }

    setAdvancingId(finalizeTarget.id);
    const res = await advanceTherapy({
      therapyId: finalizeTarget.id,
      comment: finalizeReport.trim(),
    });
    setAdvancingId(null);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    setFinalizeTarget(null);
    setFinalizeReport('');
    setFinalizeTouched(false);
    updateLocalTherapy(res.data);
    showToast(
      'success',
      `Terapia de ${res.data.patientName} finalizada y enviada para confirmación médica.`,
      'FINALIZADA',
    );
  }

  async function handleCommentSubmit(
    event: FormEvent,
    therapyId: string,
  ) {
    event.preventDefault();
    const draft = (commentDrafts[therapyId] ?? '').trim();
    if (!draft) {
      showToast(
        'error',
        'Escribe una observación clínica u operativa antes de registrar.',
        'DAM_COMMENT_REQUIRED',
      );
      return;
    }

    setCommentSubmittingId(therapyId);
    const res = await addTherapyComment({ therapyId, comment: draft });
    setCommentSubmittingId(null);

    if (!res.ok) {
      showToast('error', res.error.message, res.error.code);
      return;
    }

    setCommentDrafts((prev) => ({ ...prev, [therapyId]: '' }));
    updateLocalTherapy(res.data);
    showToast('success', 'Nota clínica registrada en la bitácora.', 'BITÁCORA');
  }

  const finalizeInvalid =
    finalizeTouched && finalizeReport.trim().length < 5;

  return (
    <div className={styles.page}>
      <header className={`${styles.headerCard} dam-surface`}>
        <div className={styles.headerText}>
          <p className="dam-field-label">Terreno · Equipo de Enfermería DAM</p>
          <h1 className={styles.title}>Mi Agenda de Terapias</h1>
          <p className={styles.subtitle}>
            Profesional asignado: <strong>{currentUser.fullName}</strong>
          </p>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Filtrar agenda">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'ACTIVAS'}
            className={`${styles.tabBtn} ${
              activeTab === 'ACTIVAS' ? styles.tabBtnActive : ''
            }`}
            onClick={() => setActiveTab('ACTIVAS')}
          >
            <span>En turno / Activas</span>
            <span className={`${styles.tabCount} dam-mono`}>
              {activeItems.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'HISTORIAL'}
            className={`${styles.tabBtn} ${
              activeTab === 'HISTORIAL' ? styles.tabBtnActive : ''
            }`}
            onClick={() => setActiveTab('HISTORIAL')}
          >
            <span>Historial</span>
            <span className={`${styles.tabCount} dam-mono`}>
              {historyItems.length}
            </span>
          </button>
        </div>
      </header>

      {loadError && (
        <ErrorBanner
          code={loadError.code}
          message={loadError.message}
          onRetry={() => void loadTherapies()}
        />
      )}

      {loading ? (
        <section className={`${styles.loadingShell} dam-surface`}>
          <LoadingSkeleton rows={3} label="Cargando terapias asignadas" />
        </section>
      ) : visibleItems.length === 0 ? (
        <section className={`${styles.emptyWrap} dam-surface`}>
          <EmptyState
            title={
              activeTab === 'ACTIVAS'
                ? 'No tienes terapias activas asignadas'
                : 'Aún no hay terapias en tu historial'
            }
            description={
              activeTab === 'ACTIVAS'
                ? 'Cuando Coordinación DAM te asigne una nueva orden de diálisis en el tablero de despacho, aparecerá aquí automáticamente.'
                : 'Aquí se mostrarán tus terapias finalizadas, confirmadas o canceladas.'
            }
          />
        </section>
      ) : (
        <div className={styles.cardGrid}>
          {visibleItems.map((therapy) => {
            const advanceBtn = getAdvanceButtonConfig(therapy.status);
            const canAdvance = canAdvanceTherapy(currentUser, therapy);
            const canComment = canAddNurseComment(currentUser, therapy);
            const draft = commentDrafts[therapy.id] ?? '';

            return (
              <article
                key={therapy.id}
                className={`${styles.card} ${
                  styles[`stripe_${therapy.priority}`]
                } dam-surface`}
              >
                <div className={styles.cardHeader}>
                  <div className={styles.patientGroup}>
                    <h2 className={styles.patientName}>
                      {therapy.patientName}
                    </h2>
                    <p className={`${styles.patientRef} dam-mono`}>
                      {therapy.patientRef} · {THERAPY_MODALITY_LABELS[therapy.modality]}
                    </p>
                  </div>

                  <div className={styles.badges}>
                    <PriorityBadge priority={therapy.priority} />
                    <StatusBadge status={therapy.status} />
                  </div>
                </div>

                <dl className={`${styles.opsGrid} dam-inner`}>
                  <div className={styles.opsCell}>
                    <dt className="dam-field-label">Clínica / Hospital</dt>
                    <dd className={styles.opsValue}>
                      {therapy.institutionName}
                    </dd>
                  </div>
                  <div className={styles.opsCell}>
                    <dt className="dam-field-label">Bloque programado</dt>
                    <dd className={`${styles.opsValue} dam-mono`}>
                      {therapy.scheduledStart && therapy.scheduledEnd
                        ? formatIsoTimeRange(
                            therapy.scheduledStart,
                            therapy.scheduledEnd,
                          )
                        : 'Sin bloque'}
                    </dd>
                  </div>
                  <div className={styles.opsCell}>
                    <dt className="dam-field-label">Máquina asignada</dt>
                    <dd className={`${styles.opsValue} dam-mono`}>
                      {therapy.machineCode ?? '—'}
                    </dd>
                  </div>
                  <div className={styles.opsCell}>
                    <dt className="dam-field-label">Médico solicitante</dt>
                    <dd className={styles.opsValue}>
                      {therapy.requestedByName}
                    </dd>
                  </div>
                </dl>

                <div className={styles.notesBlock}>
                  <p className="dam-field-label">Indicaciones médicas</p>
                  <p className={styles.notesBody}>
                    {therapy.clinicalNotes || 'Sin indicaciones adicionales.'}
                  </p>
                </div>

                <div className={styles.examsBlock}>
                  <p className="dam-field-label">
                    Exámenes adjuntos ({therapy.attachments.length})
                  </p>
                  <AttachmentList
                    attachments={therapy.attachments}
                    emptyMessage="El médico no adjuntó exámenes en esta orden."
                    onError={(msg) => showToast('error', msg)}
                  />
                </div>

                {canAdvance && advanceBtn && (
                  <div className={styles.primaryActionWrap}>
                    <Button
                      variant={advanceBtn.variant}
                      size="lg"
                      fullWidth
                      loading={advancingId === therapy.id}
                      onClick={() => void handleAdvanceClick(therapy)}
                    >
                      {advancingId === therapy.id
                        ? 'Actualizando estado…'
                        : advanceBtn.label}
                    </Button>
                  </div>
                )}

                {canComment && (
                  <form
                    className={styles.commentForm}
                    onSubmit={(e) => void handleCommentSubmit(e, therapy.id)}
                  >
                    <label
                      htmlFor={`nurse-comment-${therapy.id}`}
                      className="dam-field-label"
                    >
                      Registrar comentario clínico / operativo
                    </label>
                    <div className={styles.commentRow}>
                      <textarea
                        id={`nurse-comment-${therapy.id}`}
                        rows={2}
                        className={styles.commentInput}
                        placeholder="Ej. Acceso venoso permeable, hemodinamia estable..."
                        value={draft}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({
                            ...prev,
                            [therapy.id]: e.target.value,
                          }))
                        }
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        loading={commentSubmittingId === therapy.id}
                      >
                        {commentSubmittingId === therapy.id
                          ? 'Guardando…'
                          : 'Agregar nota'}
                      </Button>
                    </div>
                  </form>
                )}

                <details className={styles.timelineDetails}>
                  <summary className={styles.timelineSummary}>
                    Bitácora de eventos ({therapy.events.length})
                  </summary>
                  <div className={styles.timelineBody}>
                    <TherapyTimeline events={therapy.events} />
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(finalizeTarget)}
        onClose={() => setFinalizeTarget(null)}
        title="Finalizar terapia y registrar reporte"
        subtitle={
          finalizeTarget
            ? `${finalizeTarget.patientName} · ${finalizeTarget.institutionName}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setFinalizeTarget(null)}
              disabled={Boolean(advancingId)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              form="nurse-finalize-form"
              variant="confirm"
              loading={Boolean(advancingId)}
            >
              {advancingId ? 'Finalizando…' : 'Confirmar término de terapia'}
            </Button>
          </>
        }
      >
        <form
          id="nurse-finalize-form"
          className={styles.finalizeForm}
          onSubmit={(e) => void handleFinalizeSubmit(e)}
          noValidate
        >
          <p className={styles.finalizeHint}>
            Al marcar la terapia como <strong>Finalizada</strong>, el médico
            solicitante podrá revisar este reporte y cerrar la orden.
          </p>
          <label htmlFor={finalizeFieldId} className="dam-field-label">
            Reporte clínico de cierre *
          </label>
          <textarea
            ref={finalizeTextareaRef}
            id={finalizeFieldId}
            rows={4}
            className={styles.commentInput}
            placeholder="Ej. Sesión de 2 h completada sin incidentes. UF neta 1.200 mL; catéter sellado."
            value={finalizeReport}
            onChange={(e) => setFinalizeReport(e.target.value)}
            onBlur={() => setFinalizeTouched(true)}
            aria-invalid={finalizeInvalid ? 'true' : 'false'}
            aria-describedby={finalizeInvalid ? finalizeErrId : undefined}
          />
          {finalizeInvalid && (
            <p id={finalizeErrId} className={styles.errorText} role="alert">
              Ingresa el reporte clínico de término (mínimo 5 caracteres).
            </p>
          )}
        </form>
      </Modal>

      <Toast notice={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
