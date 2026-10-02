import { createZodDto } from 'nestjs-zod';
import z from 'zod';

import { DOCUMENT_TYPES } from '@repo/shared-types';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const;

const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const getDocumentUploadUrlSchema = z
  .object({
    documentType: z.enum(DOCUMENT_TYPES, {
      required_error: 'Loại tài liệu là bắt buộc',
    }),
    fileName: z.string().trim().min(1, 'Tên file là bắt buộc').max(255),
    mimeType: z.enum(ALLOWED_MIME_TYPES, {
      errorMap: () => ({ message: 'Chỉ chấp nhận file định dạng JPG, PNG, WEBP hoặc PDF' }),
    }),
    fileSizeBytes: z
      .number()
      .positive('Kích thước file phải lớn hơn 0')
      .max(MAX_DOCUMENT_SIZE_BYTES, 'Kích thước file tối đa là 10MB'),
  })
  .strict();

export class GetDocumentUploadUrlDto extends createZodDto(getDocumentUploadUrlSchema) {}

export const confirmDocumentUploadSchema = z
  .object({
    documentType: z.enum(DOCUMENT_TYPES),
    storageKey: z.string().trim().min(1, 'Storage key là bắt buộc'),
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.string().trim().min(1),
    fileSizeBytes: z.number().positive(),
  })
  .strict();

export class ConfirmDocumentUploadDto extends createZodDto(confirmDocumentUploadSchema) {}
