import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback } from 'react';

import { VENDOR_OPS_ENDPOINTS } from '@/features/vendor-ops/endpoints';
import { toCertification } from '@/features/vendor-ops/normalize';
import type {
  AdminCertificationTab,
  CertificationType,
  VendorCertification,
  VendorCertificationList,
} from '@/features/vendor-ops/types';
import { apiClient, type ApiError } from '@/lib/http/client';

import { vendorOpsKeys } from './keys';

export interface CertificationBody {
  certificationType: CertificationType;
  certificateNumber: string;
  issuingAuthority: string;
  issuedAt: string;
  expiresAt: string;
  documentAssetId: string;
}

export type UpdateCertificationBody = Partial<CertificationBody>;

function useInvalidateCertifications(): () => Promise<void> {
  const queryClient = useQueryClient();

  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: vendorOpsKeys.certifications }),
      queryClient.invalidateQueries({ queryKey: vendorOpsKeys.adminCertifications }),
    ]);
  }, [queryClient]);
}

/** The shop's own certificates, plus the "expiring soon" counter for the band. */
export function useVendorCertifications(
  page: number,
): UseQueryResult<VendorCertificationList, ApiError> {
  return useQuery<VendorCertificationList, ApiError>({
    queryKey: vendorOpsKeys.certificationList({ page }),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.CERTIFICATIONS, {
        params: { page, limit: 20 },
      });

      return { items: envelope.data.map(toCertification), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useCreateCertification(): UseMutationResult<
  VendorCertification,
  ApiError,
  CertificationBody
> {
  const invalidate = useInvalidateCertifications();

  return useMutation<VendorCertification, ApiError, CertificationBody>({
    mutationFn: async (body) =>
      toCertification(await apiClient.post(VENDOR_OPS_ENDPOINTS.CERTIFICATIONS, body)),
    onSuccess: invalidate,
  });
}

export function useUpdateCertification(): UseMutationResult<
  VendorCertification,
  ApiError,
  { id: string; body: UpdateCertificationBody }
> {
  const invalidate = useInvalidateCertifications();

  return useMutation<VendorCertification, ApiError, { id: string; body: UpdateCertificationBody }>({
    mutationFn: async ({ id, body }) =>
      toCertification(
        await apiClient.patch(VENDOR_OPS_ENDPOINTS.CERTIFICATION, body, { params: { id } }),
      ),
    onSuccess: invalidate,
  });
}

/** "Nộp hồ sơ gia hạn": the one transition the shop owns, `DRAFT → PENDING`. */
export function useSubmitCertification(): UseMutationResult<VendorCertification, ApiError, string> {
  const invalidate = useInvalidateCertifications();

  return useMutation<VendorCertification, ApiError, string>({
    mutationFn: async (id) =>
      toCertification(
        await apiClient.post(VENDOR_OPS_ENDPOINTS.CERTIFICATION_SUBMISSION, undefined, {
          params: { id },
        }),
      ),
    onSuccess: invalidate,
  });
}

export function useDeleteCertification(): UseMutationResult<undefined, ApiError, string> {
  const invalidate = useInvalidateCertifications();

  return useMutation<undefined, ApiError, string>({
    mutationFn: async (id) => {
      await apiClient.delete(VENDOR_OPS_ENDPOINTS.CERTIFICATION, { params: { id } });
      return undefined;
    },
    onSuccess: invalidate,
  });
}

/* ── Platform queue ────────────────────────────────────────────────────── */

export function useAdminCertifications(
  tab: AdminCertificationTab,
  page: number,
): UseQueryResult<VendorCertificationList, ApiError> {
  return useQuery<VendorCertificationList, ApiError>({
    queryKey: vendorOpsKeys.adminCertificationList(tab, page),
    queryFn: async () => {
      const envelope = await apiClient.getEnvelope(VENDOR_OPS_ENDPOINTS.ADMIN_CERTIFICATIONS, {
        params: { page, limit: 20, status: tab },
      });

      return { items: envelope.data.map(toCertification), meta: envelope.meta };
    },
    placeholderData: keepPreviousData,
  });
}

export function useVerifyCertification(): UseMutationResult<VendorCertification, ApiError, string> {
  const invalidate = useInvalidateCertifications();

  return useMutation<VendorCertification, ApiError, string>({
    mutationFn: async (id) =>
      toCertification(
        await apiClient.post(VENDOR_OPS_ENDPOINTS.ADMIN_CERTIFICATION_VERIFICATION, undefined, {
          params: { id },
        }),
      ),
    onSuccess: invalidate,
  });
}

/**
 * One call for both refusals: a certificate still waiting goes back as
 * `REJECTED`, one already in force is `REVOKED` and leaves the storefront at
 * once. The server decides which, from the status it finds (plan/07 §3.3).
 */
export function useRevokeCertification(): UseMutationResult<
  VendorCertification,
  ApiError,
  { id: string; rejectionReason: string }
> {
  const invalidate = useInvalidateCertifications();

  return useMutation<VendorCertification, ApiError, { id: string; rejectionReason: string }>({
    mutationFn: async ({ id, rejectionReason }) =>
      toCertification(
        await apiClient.delete(VENDOR_OPS_ENDPOINTS.ADMIN_CERTIFICATION_VERIFICATION, {
          params: { id },
          // A DELETE with a body: the reason is what the cooperative reads to
          // know what to fix, and the act is still "remove the verification".
          body: JSON.stringify({ rejectionReason }),
        }),
      ),
    onSuccess: invalidate,
  });
}
