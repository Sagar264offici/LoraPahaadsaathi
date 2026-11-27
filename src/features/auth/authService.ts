import { supabase } from '@/lib/supabase/client';
import { UserProfile, UserRole } from '@/types/domain';

export function isStaffRole(role: UserRole | undefined): boolean {
  return role === 'responder' || role === 'moderator' || role === 'dispatcher' || role === 'administrator';
}

export function canDispatchRole(role: UserRole | undefined): boolean {
  return role === 'dispatcher' || role === 'administrator';
}

export function canModerateRole(role: UserRole | undefined): boolean {
  return role === 'moderator' || role === 'dispatcher' || role === 'administrator';
}

export function mapProfileRow(row: Record<string, any>): UserProfile {
  return {
    id: String(row.id),
    fullName: String(row.full_name || 'Mountain User'),
    avatarPath: row.avatar_path ?? null,
    phone: row.phone ?? null,
    role: (row.role || 'citizen') as UserRole,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export async function fetchCurrentUserProfile(): Promise<UserProfile | null> {
  const { data: sessionRes } = await supabase.auth.getSession();
  const user = sessionRes.session?.user;
  if (!user) return null;

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle();

  if (error || !data) {
    return {
      id: user.id,
      fullName: (user.user_metadata?.full_name as string) || user.email || 'Member',
      avatarPath: null,
      phone: user.phone ?? null,
      role: 'citizen',
      createdAt: user.created_at,
      updatedAt: user.created_at,
    };
  }

  return mapProfileRow(data);
}

export async function signInWithEmail(email: string, password: string): Promise<UserProfile> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw error;
  const profile = await fetchCurrentUserProfile();
  if (!profile) throw new Error('Signed in, but profile could not be loaded.');
  return profile;
}

export async function signUpCitizen(params: {
  email: string;
  password: string;
  fullName: string;
  phone?: string;
}): Promise<{ needsEmailConfirmation: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
      },
    },
  });
  if (error) throw error;
  if (data.user && params.phone?.trim() && data.session) {
    await supabase
      .from('profiles')
      .update({ phone: params.phone.trim() })
      .eq('id', data.user.id);
  }
  return { needsEmailConfirmation: !data.session };
}

export async function updateOwnProfile(params: {
  userId: string;
  fullName: string;
  phone: string | null;
}): Promise<UserProfile> {
  const { data, error } = await supabase
    .from('profiles')
    .update({
      full_name: params.fullName.trim(),
      phone: params.phone?.trim() || null,
    })
    .eq('id', params.userId)
    .select()
    .single();
  if (error) throw error;
  return mapProfileRow(data);
}

export async function signOutAccount(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}
