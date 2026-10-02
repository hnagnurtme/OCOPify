import { createZodDto } from 'nestjs-zod';
import z from 'zod';

import { ENTITY_TYPES } from '@repo/shared-types';

const PHONE_REGEX = /^(0|\+84)[3|5|7|8|9][0-9]{8}$/;
const TAX_ID_REGEX = /^[0-9]{10}(-[0-9]{3})?$/;
const CCCD_REGEX = /^[0-9]{9,12}$/;

export const createVendorApplicationSchema = z
  .object({
    entityType: z.enum(ENTITY_TYPES, {
      required_error: 'Loại hình chủ thể là bắt buộc',
    }),
    legalName: z
      .string()
      .trim()
      .min(3, 'Tên pháp lý phải có ít nhất 3 ký tự')
      .max(255, 'Tên pháp lý không được vượt quá 255 ký tự'),
    brandName: z
      .string()
      .trim()
      .min(2, 'Tên thương hiệu/gian hàng phải có ít nhất 2 ký tự')
      .max(100, 'Tên thương hiệu không được vượt quá 100 ký tự')
      .optional(),
    taxId: z.string().trim().regex(TAX_ID_REGEX, 'Mã số thuế không đúng định dạng (10 hoặc 13 số)'),
    hotline: z.string().trim().regex(PHONE_REGEX, 'Số điện thoại hotline không hợp lệ'),
    legalRepName: z
      .string()
      .trim()
      .min(2, 'Tên người đại diện pháp luật phải có ít nhất 2 ký tự')
      .max(100),
    legalRepCccd: z.string().trim().regex(CCCD_REGEX, 'Số CCCD/CMND phải gồm 9 đến 12 chữ số'),
    addressProvince: z.string().trim().min(1, 'Tỉnh/Thành phố là bắt buộc'),
    addressDistrict: z.string().trim().min(1, 'Quận/Huyện là bắt buộc'),
    addressWard: z.string().trim().min(1, 'Phường/Xã là bắt buộc'),
    addressDetail: z.string().trim().min(3, 'Địa chỉ chi tiết là bắt buộc').max(255),
    pickupAddressDetail: z.string().trim().max(255).optional(),
    bankName: z.string().trim().max(100).optional(),
    bankAccountNumber: z.string().trim().max(50).optional(),
    bankAccountHolder: z.string().trim().max(100).optional(),
  })
  .strict();

export class CreateVendorApplicationDto extends createZodDto(createVendorApplicationSchema) {}
