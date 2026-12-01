import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import {
  createTherapy,
  updateTherapy,
  uploadTherapyAttachment,
  type DamApiError,
} from '../../api';
import { AttachmentUploader } from '../../components/ui/AttachmentList';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ErrorBanner } from '../../components/ui/StateFeedback';
import { validateTherapyWindow } from '../../domain/therapyRules';
import {
  THERAPY_MODALITY_LABELS,
  type TherapyDetail,
  type TherapyModality,
  type TherapyPriority,
} from '../../types/therapy';
import { toLocalDateTimeInput } from '../../utils/date';
import styles from './NewTherapyModal.module.css';

export interface NewTherapyModalProps {
  open: boolean;
  editingTherapy?: TherapyDetail | null;
  onClose: () => void;
  onSaved: (saved: TherapyDetail, warnings?: string[]) => void;
}

type FieldKey =
  | 'patientName'
  | 'patientRef'
  | 'windowStart'
  | 'windowEnd'
  | 'clinicalNotes';

function buildDefaultWindow(): { start: string; end: string } {
  const start = new Date(Date.now() + 60 * 60 * 1000);
  start.setMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 4 * 60 * 60 * 1000);
  return {
    start: toLocalDateTimeInput(start),
    end: toLocalDateTimeInput(end),
  };
}

export function NewTherapyModal({
  open,
  editingTherapy = null,
  onClose,
  onSaved,
}: NewTherapyModalProps) {
  const formId = useId();
  const isEditing = Boolean(editingTherapy);

  const [patientName, setPatientName] = useState('');
  const [patientRef, setPatientRef] = useState('');
  const [modality, setModality] = useState<TherapyModality>('HEMODIALISIS');
  const [priority, setPriority] = useState<TherapyPriority>('ALTA');
  const [durationHours, setDurationHours] = useState<number>(2);
  const [windowStart, setWindowStart] = useState('');
  const [windowEnd, setWindowEnd] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);

  const [touched, setTouched] = useState<Partial<Record<FieldKey, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<DamApiError | null>(null);

  const patientNameRef = useRef<HTMLInputElement>(null);
  const patientRefRef = useRef<HTMLInputElement>(null);
  const windowStartRef = useRef<HTMLInputElement>(null);
  const windowEndRef = useRef<HTMLInputElement>(null);
  const clinicalNotesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;

    if (editingTherapy) {
      setPatientName(editingTherapy.patientName);
      setPatientRef(editingTherapy.patientRef);
      setModality(editingTherapy.modality);
      setPriority(editingTherapy.priority);
      setDurationHours(editingTherapy.durationHours);
      setWindowStart(toLocalDateTimeInput(new Date(editingTherapy.windowStart)));
      setWindowEnd(toLocalDateTimeInput(new Date(editingTherapy.windowEnd)));
      setClinicalNotes(editingTherapy.clinicalNotes);
    } else {
      const defaults = buildDefaultWindow();
      setPatientName('');
      setPatientRef('');
      setModality('HEMODIALISIS');
      setPriority('ALTA');
      setDurationHours(2);
      setWindowStart(defaults.start);
      setWindowEnd(defaults.end);
      setClinicalNotes('');
    }

    setStagedFiles([]);
    setTouched({});
    setSubmitted(false);
    setSubmitError(null);
  }, [open, editingTherapy]);

  const patientNameError =
    patientName.trim().length < 3
      ? 'Ingresa el nombre completo del paciente (mínimo 3 caracteres).'
      : null;

  const patientRefError =
    patientRef.trim().length < 2
      ? 'Ingresa la ubicación o cama (ej. UCI-CAMA-04).'
      : null;

  const windowCheck = validateTherapyWindow(windowStart, windowEnd, {
    allowPast: isEditing,
  });

  const windowStartError = !windowStart
    ? 'Selecciona fecha y hora de inicio.'
    : !windowCheck.valid && windowCheck.code === 'DAM_PAST_TIME'
      ? 'La ventana solicitada no puede estar en el pasado.'
      : null;

  const windowEndError = !windowEnd
    ? 'Selecciona fecha y hora de término.'
    : !windowCheck.valid && windowCheck.code === 'DAM_INVALID_TIME_RANGE'
      ? 'La hora de término debe ser posterior al inicio.'
      : null;

  const clinicalNotesError =
    clinicalNotes.trim().length < 5
      ? 'Incluye indicaciones clínicas breves para el equipo DAM.'
      : null;

  const showError = (field: FieldKey, error: string | null) =>
    Boolean((touched[field] || submitted) && error);

  function markTouched(field: FieldKey) {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }

  function handleStageFile(file: File) {
    setStagedFiles((prev) => {
      const duplicate = prev.some(
        (item) => item.name === file.name && item.size === file.size,
      );
      return duplicate ? prev : [...prev, file];
    });
  }

  function handleRemoveStaged(index: number) {
    setStagedFiles((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setSubmitError(null);

    if (patientNameError) {
      patientNameRef.current?.focus();
      return;
    }
    if (patientRefError) {
      patientRefRef.current?.focus();
      return;
    }
    if (windowStartError) {
      windowStartRef.current?.focus();
      return;
    }
    if (windowEndError) {
      windowEndRef.current?.focus();
      return;
    }
    if (clinicalNotesError) {
      clinicalNotesRef.current?.focus();
      return;
    }

    setSubmitting(true);

    const res = editingTherapy
      ? await updateTherapy({
          therapyId: editingTherapy.id,
          patientName,
          patientRef,
          modality,
          priority,
          durationHours,
          windowStart: new Date(windowStart),
          windowEnd: new Date(windowEnd),
          clinicalNotes,
          expectedVersion: editingTherapy.version,
        })
      : await createTherapy({
          patientName,
          patientRef,
          modality,
          priority,
          durationHours,
          windowStart: new Date(windowStart),
          windowEnd: new Date(windowEnd),
          clinicalNotes,
        });

    if (!res.ok) {
      setSubmitting(false);
      setSubmitError(res.error);
      return;
    }

    const warnings: string[] = [];
    let latestDetail = res.data;

    if (!editingTherapy && stagedFiles.length > 0) {
      for (const file of stagedFiles) {
        const upRes = await uploadTherapyAttachment({
          therapyId: latestDetail.id,
          file,
        });
        if (upRes.ok) {
          latestDetail = {
            ...latestDetail,
            attachments: [...latestDetail.attachments, upRes.data],
            attachmentCount: latestDetail.attachments.length + 1,
          };
        } else {
          warnings.push(`${file.name}: ${upRes.error.message}`);
        }
      }
    }

    setSubmitting(false);
    onSaved(latestDetail, warnings.length > 0 ? warnings : undefined);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={
        isEditing ? 'Editar solicitud médica' : 'Nueva solicitud de diálisis'
      }
      subtitle={
        isEditing && editingTherapy
          ? `Orden #${editingTherapy.id.slice(0, 6).toUpperCase()} · Solo editable antes de asignación`
          : 'Completa los antecedentes clínicos y adjunta exámenes de respaldo'
      }
      footer={
        <>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            loading={submitting}
          >
            {submitting
              ? 'Guardando…'
              : isEditing
                ? 'Guardar cambios'
                : 'Enviar solicitud'}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        className={styles.form}
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
      >
        {submitError && (
          <ErrorBanner
            code={submitError.code}
            message={submitError.message}
          />
        )}

        <div className={styles.rowTwo}>
          <div className={styles.field}>
            <label htmlFor={`${formId}-patient`} className="dam-field-label">
              Paciente *
            </label>
            <input
              ref={patientNameRef}
              id={`${formId}-patient`}
              type="text"
              className={styles.input}
              placeholder="Ej. Jorge Morales R."
              value={patientName}
              onChange={(e) => setPatientName(e.target.value)}
              onBlur={() => markTouched('patientName')}
              aria-invalid={
                showError('patientName', patientNameError) ? 'true' : 'false'
              }
              aria-describedby={
                showError('patientName', patientNameError)
                  ? `${formId}-patient-err`
                  : undefined
              }
            />
            {showError('patientName', patientNameError) && (
              <p
                id={`${formId}-patient-err`}
                className={styles.errorText}
                role="alert"
              >
                {patientNameError}
              </p>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor={`${formId}-ref`} className="dam-field-label">
              Unidad / Cama *
            </label>
            <input
              ref={patientRefRef}
              id={`${formId}-ref`}
              type="text"
              className={`${styles.input} dam-mono`}
              placeholder="Ej. UCI-CAMA-04"
              value={patientRef}
              onChange={(e) => setPatientRef(e.target.value)}
              onBlur={() => markTouched('patientRef')}
              aria-invalid={
                showError('patientRef', patientRefError) ? 'true' : 'false'
              }
              aria-describedby={
                showError('patientRef', patientRefError)
                  ? `${formId}-ref-err`
                  : undefined
              }
            />
            {showError('patientRef', patientRefError) && (
              <p
                id={`${formId}-ref-err`}
                className={styles.errorText}
                role="alert"
              >
                {patientRefError}
              </p>
            )}
          </div>
        </div>

        <div className={styles.rowThree}>
          <div className={styles.field}>
            <label htmlFor={`${formId}-modality`} className="dam-field-label">
              Modalidad
            </label>
            <select
              id={`${formId}-modality`}
              className={styles.select}
              value={modality}
              onChange={(e) => setModality(e.target.value as TherapyModality)}
            >
              {(Object.keys(THERAPY_MODALITY_LABELS) as TherapyModality[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {THERAPY_MODALITY_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor={`${formId}-priority`} className="dam-field-label">
              Prioridad
            </label>
            <select
              id={`${formId}-priority`}
              className={`${styles.select} dam-mono`}
              value={priority}
              onChange={(e) => setPriority(e.target.value as TherapyPriority)}
            >
              <option value="URGENTE">URGENTE</option>
              <option value="ALTA">ALTA</option>
              <option value="NORMAL">NORMAL</option>
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor={`${formId}-duration`} className="dam-field-label">
              Duración estimada
            </label>
            <select
              id={`${formId}-duration`}
              className={`${styles.select} dam-mono`}
              value={durationHours}
              onChange={(e) => setDurationHours(Number(e.target.value))}
            >
              <option value={1}>1 hora</option>
              <option value={2}>2 horas</option>
              <option value={3}>3 horas</option>
              <option value={4}>4 horas</option>
              <option value={5}>5 horas</option>
              <option value={6}>6 horas</option>
            </select>
          </div>
        </div>

        <div className={styles.rowTwo}>
          <div className={styles.field}>
            <label htmlFor={`${formId}-wstart`} className="dam-field-label">
              Inicio ventana requerida *
            </label>
            <span id={`${formId}-wstart-hint`} className={styles.hint}>
              Desde qué hora puede comenzar el procedimiento
            </span>
            <input
              ref={windowStartRef}
              id={`${formId}-wstart`}
              type="datetime-local"
              className={`${styles.input} dam-mono`}
              value={windowStart}
              onChange={(e) => setWindowStart(e.target.value)}
              onBlur={() => markTouched('windowStart')}
              aria-invalid={
                showError('windowStart', windowStartError) ? 'true' : 'false'
              }
              aria-describedby={
                showError('windowStart', windowStartError)
                  ? `${formId}-wstart-hint ${formId}-wstart-err`
                  : `${formId}-wstart-hint`
              }
            />
            {showError('windowStart', windowStartError) && (
              <p
                id={`${formId}-wstart-err`}
                className={styles.errorText}
                role="alert"
              >
                {windowStartError}
              </p>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor={`${formId}-wend`} className="dam-field-label">
              Término ventana requerida *
            </label>
            <span id={`${formId}-wend-hint`} className={styles.hint}>
              Límite máximo para completar la terapia
            </span>
            <input
              ref={windowEndRef}
              id={`${formId}-wend`}
              type="datetime-local"
              className={`${styles.input} dam-mono`}
              value={windowEnd}
              onChange={(e) => setWindowEnd(e.target.value)}
              onBlur={() => markTouched('windowEnd')}
              aria-invalid={
                showError('windowEnd', windowEndError) ? 'true' : 'false'
              }
              aria-describedby={
                showError('windowEnd', windowEndError)
                  ? `${formId}-wend-hint ${formId}-wend-err`
                  : `${formId}-wend-hint`
              }
            />
            {showError('windowEnd', windowEndError) && (
              <p
                id={`${formId}-wend-err`}
                className={styles.errorText}
                role="alert"
              >
                {windowEndError}
              </p>
            )}
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor={`${formId}-notes`} className="dam-field-label">
            Indicaciones clínicas y acceso vascular *
          </label>
          <span id={`${formId}-notes-hint`} className={styles.hint}>
            Ej. balance meta, anticoagulación, acceso catéter, parámetros clave
          </span>
          <textarea
            ref={clinicalNotesRef}
            id={`${formId}-notes`}
            rows={3}
            className={styles.textarea}
            value={clinicalNotes}
            onChange={(e) => setClinicalNotes(e.target.value)}
            onBlur={() => markTouched('clinicalNotes')}
            aria-invalid={
              showError('clinicalNotes', clinicalNotesError) ? 'true' : 'false'
            }
            aria-describedby={
              showError('clinicalNotes', clinicalNotesError)
                ? `${formId}-notes-hint ${formId}-notes-err`
                : `${formId}-notes-hint`
            }
          />
          {showError('clinicalNotes', clinicalNotesError) && (
            <p
              id={`${formId}-notes-err`}
              className={styles.errorText}
              role="alert"
            >
              {clinicalNotesError}
            </p>
          )}
        </div>

        {!isEditing && (
          <div className={styles.stagedBox}>
            <AttachmentUploader
              label="Exámenes previos (opcional)"
              onUploadFile={handleStageFile}
            />
            {stagedFiles.length > 0 && (
              <ul className={styles.stagedList}>
                {stagedFiles.map((file, idx) => (
                  <li key={`${file.name}-${idx}`} className={styles.stagedItem}>
                    <span className={`${styles.stagedName} dam-mono`}>
                      {file.name} ({Math.round(file.size / 1024)} KB)
                    </span>
                    <button
                      type="button"
                      className={styles.removeBtn}
                      onClick={() => handleRemoveStaged(idx)}
                    >
                      Quitar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}
