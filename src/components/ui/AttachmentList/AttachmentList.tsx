import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { DAM_ERROR_MESSAGES, getAttachmentSignedUrl } from '../../../api';
import { validateAttachmentFile } from '../../../domain/therapyRules';
import type { TherapyAttachment } from '../../../types/therapy';
import { formatDateTimeShort } from '../../../utils/date';
import { Button } from '../Button';
import styles from './AttachmentList.module.css';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatMimeLabel(mime: string): string {
  if (mime === 'application/pdf') return 'PDF';
  if (mime === 'image/png') return 'PNG';
  if (mime === 'image/jpeg') return 'JPG';
  return 'ARCHIVO';
}

export interface AttachmentListProps {
  attachments: TherapyAttachment[];
  emptyMessage?: string;
  onError?: (message: string) => void;
}

export function AttachmentList({
  attachments,
  emptyMessage = 'No hay exámenes adjuntos en esta solicitud.',
  onError,
}: AttachmentListProps) {
  const [openingId, setOpeningId] = useState<string | null>(null);

  async function handleOpen(att: TherapyAttachment) {
    setOpeningId(att.id);
    const res = await getAttachmentSignedUrl(att.storagePath);
    setOpeningId(null);

    if (!res.ok) {
      onError?.(res.error.message);
      return;
    }

    window.open(res.data, '_blank', 'noopener,noreferrer');
  }

  if (attachments.length === 0) {
    return <p className={styles.emptyText}>{emptyMessage}</p>;
  }

  return (
    <ul className={styles.list}>
      {attachments.map((att) => (
        <li key={att.id} className={styles.item}>
          <div className={styles.fileInfo}>
            <div className={styles.fileHeader}>
              <span className={`${styles.mimePill} dam-mono`}>
                {formatMimeLabel(att.mimeType)}
              </span>
              <span className={styles.fileName}>{att.fileName}</span>
            </div>
            <p className={`${styles.fileMeta} dam-mono`}>
              {formatFileSize(att.sizeBytes)} · {formatDateTimeShort(att.createdAt)}
              {att.uploadedByName ? ` · ${att.uploadedByName}` : ''}
            </p>
          </div>
          <Button
            variant="secondary"
            loading={openingId === att.id}
            onClick={() => void handleOpen(att)}
          >
            {openingId === att.id ? 'Abriendo…' : 'Abrir / Descargar'}
          </Button>
        </li>
      ))}
    </ul>
  );
}

export interface AttachmentUploaderProps {
  onUploadFile: (file: File) => Promise<void> | void;
  disabled?: boolean;
  disabledReason?: string;
  uploading?: boolean;
  label?: string;
}

export function AttachmentUploader({
  onUploadFile,
  disabled = false,
  disabledReason,
  uploading = false,
  label = 'Adjuntar examen clínico',
}: AttachmentUploaderProps) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const [dragOver, setDragOver] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  async function processFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setValidationError(null);

    const file = files[0];
    const check = validateAttachmentFile(file);
    if (!check.valid) {
      setValidationError(DAM_ERROR_MESSAGES[check.code]);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    await onUploadFile(file);
    if (inputRef.current) inputRef.current.value = '';
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    void processFiles(event.target.files);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    if (disabled || uploading) return;
    void processFiles(event.dataTransfer.files);
  }

  if (disabled && disabledReason) {
    return (
      <p className={styles.lockedNote} role="status">
        {disabledReason}
      </p>
    );
  }

  const describedBy = validationError ? `${hintId} ${errorId}` : hintId;

  return (
    <div className={styles.uploaderWrap}>
      <label htmlFor={inputId} className="dam-field-label">
        {label}
      </label>
      <p id={hintId} className={`${styles.hint} dam-mono`}>
        Formatos permitidos: PDF, PNG o JPG · Máximo 5 MB
      </p>
      <div
        className={`${styles.dropzone} ${dragOver ? styles.dropzoneActive : ''} ${
          validationError ? styles.dropzoneError : ''
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled && !uploading) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className={styles.fileInput}
          accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
          disabled={disabled || uploading}
          aria-invalid={validationError ? 'true' : 'false'}
          aria-describedby={describedBy}
          onChange={handleChange}
        />
        <Button
          variant="secondary"
          disabled={disabled || uploading}
          loading={uploading}
          onClick={() => inputRef.current?.click()}
        >
          {uploading ? 'Subiendo examen…' : 'Seleccionar archivo'}
        </Button>
        <span className={styles.dropHint}>
          o arrastra un archivo aquí
        </span>
      </div>

      {validationError && (
        <p id={errorId} className={styles.errorText} role="alert">
          {validationError}
        </p>
      )}
    </div>
  );
}
