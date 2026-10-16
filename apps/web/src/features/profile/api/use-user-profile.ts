import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { useAuthStore } from '@/entities/session';
import { PROFILE_ENDPOINTS } from '@/features/profile/endpoints';
import type { UpdateProfilePayload, UserProfileData } from '@/features/profile/types';
import { rawRequest, type ApiError } from '@/lib/http/client';

export const USER_PROFILE_QUERY_KEY = ['user-profile'] as const;

export function useUserProfile(): UseQueryResult<UserProfileData, ApiError> {
  const isAuthenticated = useAuthStore((s) => s.status === 'authenticated');

  return useQuery<UserProfileData, ApiError>({
    queryKey: USER_PROFILE_QUERY_KEY,
    queryFn: () => rawRequest<UserProfileData>(PROFILE_ENDPOINTS.PROFILE, { method: 'GET' }),
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });
}

export function useUpdateProfile(): UseMutationResult<
  UserProfileData,
  ApiError,
  UpdateProfilePayload
> {
  const queryClient = useQueryClient();
  const setUser = useAuthStore((s) => s.setUser);
  const currentUser = useAuthStore((s) => s.user);

  return useMutation<UserProfileData, ApiError, UpdateProfilePayload>({
    mutationFn: (data) =>
      rawRequest<UserProfileData>(PROFILE_ENDPOINTS.PROFILE, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(USER_PROFILE_QUERY_KEY, updated);
      if (currentUser) {
        setUser({
          ...currentUser,
          fullName: updated.fullName,
          avatarUrl: updated.avatarUrl,
        });
      }
    },
  });
}

function putToStorage(
  url: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT', url, true);
    request.setRequestHeader('Content-Type', file.type);

    if (onProgress !== undefined) {
      request.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          onProgress(Math.round((event.loaded / event.total) * 100));
        }
      });
    }

    request.addEventListener('load', () => {
      const isOk = request.status >= 200 && request.status < 300;
      if (isOk) resolve();
      else reject(new Error(`Storage refused the upload (${String(request.status)})`));
    });

    request.addEventListener('error', () => {
      reject(new Error('Network error while uploading'));
    });

    request.addEventListener('abort', () => {
      reject(new Error('Upload aborted'));
    });

    request.send(file);
  });
}

export type UploadAvatarInput =
  | File
  | {
      file: File;
      onProgress?: (percent: number) => void;
    };

export function useUploadAvatar(): UseMutationResult<string, ApiError | Error, UploadAvatarInput> {
  return useMutation<string, ApiError | Error, UploadAvatarInput>({
    mutationFn: async (input) => {
      const file = input instanceof File ? input : input.file;
      const onProgress = input instanceof File ? undefined : input.onProgress;

      const presigned = await rawRequest<{
        uploadUrl: string;
        storageKey: string;
        publicUrl: string;
      }>(PROFILE_ENDPOINTS.AVATAR_PRESIGNED_URL, {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          fileSizeBytes: file.size,
        }),
      });

      await putToStorage(presigned.uploadUrl, file, onProgress);
      return presigned.publicUrl;
    },
  });
}
