import { create } from 'zustand';

import { useSessionStore } from '@/entities/session';
import { apiRequest, isRecord } from '@/services/api-client';
import type { AuthUser } from '@/services/auth';

export type UserGender = 'MALE' | 'FEMALE' | 'OTHER';

export interface ProfileUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  maskedEmail: string;
  phoneNumber: string | null;
  maskedPhoneNumber: string | null;
  gender: UserGender | null;
  dateOfBirth: string | null;
  avatarUrl: string | null;
  role: string;
  vendorId: string | null;
}

export interface UpdateProfileInput {
  fullName: string;
  phoneNumber?: string | null;
  gender?: UserGender | null;
  dateOfBirth?: string | null;
  avatarUrl?: string | null;
}

interface ProfileState {
  profile: ProfileUser | null;
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  fetchProfile: () => Promise<ProfileUser | null>;
  saveProfile: (input: UpdateProfileInput) => Promise<ProfileUser>;
  setLocalGender: (gender: UserGender) => void;
  reset: () => void;
}

function unwrapData(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  if (isRecord(payload['data'])) return payload['data'];
  return payload;
}

function readString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function readNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function readGender(value: unknown): UserGender | null {
  if (value === 'MALE' || value === 'FEMALE' || value === 'OTHER') {
    return value;
  }
  return null;
}

function parseProfileUser(raw: Record<string, unknown>, sessionUser: AuthUser | null): ProfileUser {
  const email = readString(raw['email'], sessionUser?.email ?? '');
  const fallbackUsername = email.includes('@') ? (email.split('@')[0] ?? email) : email;

  return {
    id: readString(raw['id'], sessionUser?.id ?? ''),
    username: readString(raw['username'], fallbackUsername),
    fullName: readString(raw['fullName'], sessionUser?.fullName ?? ''),
    email,
    maskedEmail: readString(raw['maskedEmail'], email),
    phoneNumber: readNullableString(raw['phoneNumber']),
    maskedPhoneNumber: readNullableString(raw['maskedPhoneNumber']),
    gender: readGender(raw['gender']),
    dateOfBirth: readNullableString(raw['dateOfBirth']),
    avatarUrl: readNullableString(raw['avatarUrl']) ?? sessionUser?.avatarUrl ?? null,
    role: readString(raw['role'], sessionUser?.role ?? 'CUSTOMER'),
    vendorId: readNullableString(raw['vendorId']) ?? sessionUser?.vendorId ?? null,
  };
}

function syncSessionUser(profile: ProfileUser): void {
  const session = useSessionStore.getState();
  if (!session.accessToken || !session.user) return;
  session.setAuth(session.accessToken, {
    ...session.user,
    fullName: profile.fullName || session.user.fullName,
    email: profile.email || session.user.email,
    avatarUrl: profile.avatarUrl,
  });
}

export function resolveProfileUser(
  profile: ProfileUser | null,
  sessionUser: AuthUser | null,
): ProfileUser | null {
  if (profile) return profile;
  if (!sessionUser) return null;

  const email = sessionUser.email;
  const username = email.includes('@') ? (email.split('@')[0] ?? email) : email;
  return {
    id: sessionUser.id,
    username,
    fullName: sessionUser.fullName,
    email,
    maskedEmail: email,
    phoneNumber: null,
    maskedPhoneNumber: null,
    gender: null,
    dateOfBirth: null,
    avatarUrl: sessionUser.avatarUrl ?? null,
    role: sessionUser.role,
    vendorId: sessionUser.vendorId ?? null,
  };
}

export const useProfileStore = create<ProfileState>((set, get) => ({
  profile: null,
  isLoading: false,
  isSaving: false,
  error: null,
  fetchProfile: async () => {
    const session = useSessionStore.getState();
    if (!session.accessToken) {
      set({ profile: resolveProfileUser(null, session.user), isLoading: false, error: null });
      return resolveProfileUser(null, session.user);
    }

    set({ isLoading: true, error: null });
    try {
      const payload = await apiRequest('/user-profile');
      const data = unwrapData(payload);
      if (!data) {
        const fallback = resolveProfileUser(get().profile, session.user);
        set({ profile: fallback, isLoading: false, error: null });
        return fallback;
      }
      const parsed = parseProfileUser(data, session.user);
      syncSessionUser(parsed);
      set({ profile: parsed, isLoading: false, error: null });
      return parsed;
    } catch (error: unknown) {
      const fallback = resolveProfileUser(get().profile, session.user);
      const message = error instanceof Error ? error.message : 'Không thể tải thông tin hồ sơ.';
      set({ profile: fallback, isLoading: false, error: message });
      return fallback;
    }
  },
  saveProfile: async (input) => {
    const session = useSessionStore.getState();
    const current = resolveProfileUser(get().profile, session.user);
    const nextOptimistic: ProfileUser = {
      id: current?.id ?? '',
      username: current?.username ?? '',
      fullName: input.fullName.trim(),
      email: current?.email ?? '',
      maskedEmail: current?.maskedEmail ?? current?.email ?? '',
      phoneNumber:
        input.phoneNumber !== undefined ? input.phoneNumber : (current?.phoneNumber ?? null),
      maskedPhoneNumber:
        input.phoneNumber !== undefined ? input.phoneNumber : (current?.maskedPhoneNumber ?? null),
      gender: input.gender !== undefined ? input.gender : (current?.gender ?? null),
      dateOfBirth:
        input.dateOfBirth !== undefined ? input.dateOfBirth : (current?.dateOfBirth ?? null),
      avatarUrl: input.avatarUrl !== undefined ? input.avatarUrl : (current?.avatarUrl ?? null),
      role: current?.role ?? 'CUSTOMER',
      vendorId: current?.vendorId ?? null,
    };

    if (!session.accessToken) {
      throw new Error('Vui lòng đăng nhập để cập nhật hồ sơ.');
    }

    set({ isSaving: true, error: null });
    try {
      const payload = await apiRequest('/user-profile', {
        method: 'PATCH',
        body: {
          fullName: nextOptimistic.fullName,
          phoneNumber: nextOptimistic.phoneNumber,
          gender: nextOptimistic.gender,
          dateOfBirth: nextOptimistic.dateOfBirth,
          avatarUrl: nextOptimistic.avatarUrl,
        },
      });
      const data = unwrapData(payload);
      const saved = data ? parseProfileUser(data, session.user) : nextOptimistic;
      syncSessionUser(saved);
      set({ profile: saved, isSaving: false, error: null });
      return saved;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể lưu hồ sơ.';
      set({ isSaving: false, error: message });
      throw error;
    }
  },
  setLocalGender: (gender) => {
    const session = useSessionStore.getState();
    const current = resolveProfileUser(get().profile, session.user);
    if (!current) return;
    set({ profile: { ...current, gender } });
  },
  reset: () => {
    set({ profile: null, isLoading: false, isSaving: false, error: null });
  },
}));

export function getInitials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] ?? '';
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : '';
  return `${first}${last}`.toUpperCase() || 'U';
}
