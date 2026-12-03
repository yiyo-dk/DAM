import type { SupabaseClient } from '@supabase/supabase-js';
import { validateAttachmentFile } from '../domain/therapyRules';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type { TherapyAttachment, UploadAttachmentInput } from '../types/therapy';
import {
  demoGetAttachmentUrl,
  demoListAttachments,
  demoUploadAttachment,
} from './demoStore';
import { createDamError, parseDamError } from './errors';
import type { ApiResult } from './therapies';

export const EXAMS_BUCKET = 'exams';

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'examen';
}

function generateObjectKey(therapyId: string, fileName: string): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
  return `${therapyId}/${uuid}-${sanitizeFileName(fileName)}`;
}

export async function uploadTherapyAttachment(
  input: UploadAttachmentInput,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyAttachment>> {
  const validation = validateAttachmentFile(input.file);
  if (!validation.valid) {
    return { ok: false, error: createDamError(validation.code) };
  }

  if (!client && !isSupabaseConfigured()) {
    return demoUploadAttachment(input);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const storagePath = generateObjectKey(input.therapyId, input.file.name);

    const { error: uploadError } = await supabase.storage
      .from(EXAMS_BUCKET)
      .upload(storagePath, input.file, {
        contentType: input.file.type || undefined,
        upsert: false,
      });

    if (uploadError) {
      return { ok: false, error: parseDamError(uploadError) };
    }

    const { data: attachmentId, error: registerError } = await supabase.rpc(
      'register_attachment',
      {
        p_therapy_id: input.therapyId,
        p_file_name: input.file.name,
        p_storage_path: storagePath,
        p_mime_type: input.file.type || 'application/octet-stream',
        p_size_bytes: input.file.size,
      },
    );

    if (registerError) {
      await supabase.storage.from(EXAMS_BUCKET).remove([storagePath]);
      return { ok: false, error: parseDamError(registerError) };
    }

    const { data: row, error: fetchError } = await supabase
      .from('attachments')
      .select(
        'id, therapy_id, uploaded_by, file_name, storage_path, mime_type, size_bytes, created_at',
      )
      .eq('id', String(attachmentId))
      .single();

    if (fetchError || !row) {
      return {
        ok: false,
        error: parseDamError(fetchError ?? 'DAM_UPLOAD_ERROR'),
      };
    }

    return {
      ok: true,
      data: {
        id: row.id,
        therapyId: row.therapy_id,
        uploadedBy: row.uploaded_by,
        fileName: row.file_name,
        storagePath: row.storage_path,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        createdAt: row.created_at,
      },
    };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function listTherapyAttachments(
  therapyId: string,
  client?: SupabaseClient,
): Promise<ApiResult<TherapyAttachment[]>> {
  if (!client && !isSupabaseConfigured()) {
    return demoListAttachments(therapyId);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase
      .from('attachments')
      .select(
        'id, therapy_id, uploaded_by, file_name, storage_path, mime_type, size_bytes, created_at',
      )
      .eq('therapy_id', therapyId)
      .order('created_at', { ascending: true });

    if (error) {
      return { ok: false, error: parseDamError(error) };
    }

    return {
      ok: true,
      data: (data ?? []).map((row) => ({
        id: row.id,
        therapyId: row.therapy_id,
        uploadedBy: row.uploaded_by,
        fileName: row.file_name,
        storagePath: row.storage_path,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        createdAt: row.created_at,
      })),
    };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function getAttachmentSignedUrl(
  storagePath: string,
  client?: SupabaseClient,
): Promise<ApiResult<string>> {
  if (!client && !isSupabaseConfigured()) {
    return demoGetAttachmentUrl(storagePath);
  }

  try {
    const supabase = client ?? getSupabaseClient();
    const { data, error } = await supabase.storage
      .from(EXAMS_BUCKET)
      .createSignedUrl(storagePath, 300);

    if (error || !data?.signedUrl) {
      return {
        ok: false,
        error: parseDamError(error ?? 'DAM_FORBIDDEN'),
      };
    }

    return { ok: true, data: data.signedUrl };
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}
