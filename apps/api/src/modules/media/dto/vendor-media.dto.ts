import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * What the file is for. The client sends this and nothing else about storage:
 * the server maps it to a visibility, a bucket, a key prefix and the status the
 * asset lands in (DR-0025 Q27). A `visibility` field taken from the client
 * would be a field that lets a shop publish its own documents.
 */
export const VENDOR_MEDIA_PURPOSES = [
  'STORE_LOGO',
  'STORE_COVER',
  'PRODUCT_IMAGE',
  'CERTIFICATION_DOCUMENT',
] as const;

export type VendorMediaPurpose = (typeof VENDOR_MEDIA_PURPOSES)[number];

/** DR-0001: 10 MB, and exactly these four types. */
export const VENDOR_MEDIA_MAX_BYTES = 10 * 1024 * 1024;

export const VENDOR_MEDIA_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const VENDOR_MEDIA_MIME_TYPES = [
  ...VENDOR_MEDIA_IMAGE_MIME_TYPES,
  'application/pdf',
] as const;

export const CreateVendorMediaUploadSchema = z
  .object({
    purpose: z.enum(VENDOR_MEDIA_PURPOSES),
    fileName: z.string().trim().min(1, 'Tên file không được để trống').max(255),
    mimeType: z.enum(VENDOR_MEDIA_MIME_TYPES, {
      errorMap: () => ({
        message: 'Chỉ chấp nhận image/jpeg, image/png, image/webp hoặc application/pdf',
      }),
    }),
    fileSizeBytes: z
      .number()
      .int()
      .positive('Kích thước file phải lớn hơn 0')
      .max(VENDOR_MEDIA_MAX_BYTES, 'Kích thước tối đa là 10MB'),
  })
  .strict()
  .superRefine((value, ctx) => {
    // A PDF is a certificate scan; it is never a storefront image, and the
    // image pipeline (sharp) cannot decode one.
    if (value.mimeType === 'application/pdf' && value.purpose !== 'CERTIFICATION_DOCUMENT') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['mimeType'],
        message: 'Tệp PDF chỉ dùng cho tài liệu chứng nhận',
      });
    }
  });

export class CreateVendorMediaUploadDto extends createZodDto(CreateVendorMediaUploadSchema) {}

export const ConfirmVendorMediaUploadSchema = z.object({}).strict();

export class ConfirmVendorMediaUploadDto extends createZodDto(ConfirmVendorMediaUploadSchema) {}
