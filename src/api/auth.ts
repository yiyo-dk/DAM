import type { SupabaseClient } from '@supabase/supabase-js';
import { getSupabaseClient } from '../lib/supabase';
import type { UserProfile, UserRole } from '../types/therapy';
import { createDamError, parseDamError } from './errors';
import type { ApiResult } from './therapies';

interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  institution_id: string | null;
  active: boolean;
  institutions?: { name: string | null } | { name: string | null }[] | null;
}

function institutionNameOf(row: ProfileRow): string | undefined {
  const relation = Array.isArray(row.institutions)
    ? row.institutions[0]
    : row.institutions;
  return relation?.name ?? undefined;
}

function mapProfile(row: ProfileRow): UserProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    institutionId: row.institution_id,
    institutionName: institutionNameOf(row),
    active: row.active,
  };
}

async function fetchProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<ApiResult<UserProfile>> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, role, institution_id, active, institutions(name)')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: parseDamError(error) };
  }

  if (!data || !(data as ProfileRow).active) {
    await supabase.auth.signOut();
    return {
      ok: false,
      error: {
        ...createDamError('DAM_FORBIDDEN'),
        message: 'Tu cuenta no tiene un perfil activo en DAM.',
      },
    };
  }

  return { ok: true, data: mapProfile(data as ProfileRow) };
}

export async function signIn(
  email: string,
  password: string,
): Promise<ApiResult<UserProfile>> {
  try {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error || !data.user) {
      const status = (error as { status?: number } | null)?.status;
      if (status === 400 || status === 401) {
        return {
          ok: false,
          error: {
            ...createDamError('DAM_AUTH_REQUIRED', error?.message),
            message: 'Correo o contraseña incorrectos.',
          },
        };
      }
      return { ok: false, error: parseDamError(error) };
    }

    return fetchProfile(supabase, data.user.id);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export async function signOut(): Promise<void> {
  try {
    await getSupabaseClient().auth.signOut();
  } catch {
    return;
  }
}

export async function fetchSessionProfile(): Promise<
  ApiResult<UserProfile | null>
> {
  try {
    const supabase = getSupabaseClient();
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user) {
      return { ok: true, data: null };
    }
    return fetchProfile(supabase, user.id);
  } catch (err) {
    return { ok: false, error: parseDamError(err) };
  }
}

export function onSignedOut(callback: () => void): () => void {
  const { data } = getSupabaseClient().auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
      callback();
    }
  });
  return () => data.subscription.unsubscribe();
}
