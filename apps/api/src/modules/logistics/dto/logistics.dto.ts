import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const ShippingStatusEnum = z.enum([
  'READY_TO_PICK',
  'PICKED',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNING',
  'RETURNED',
  'CANCELLED',
]);

export const UpdateShipmentStatusSchema = z.object({
  shippingStatus: ShippingStatusEnum,
  codCollected: z.boolean().optional(),
  failureReason: z.string().max(300).optional(),
  notes: z.string().max(500).optional(),
});

export class UpdateShipmentStatusDto extends createZodDto(UpdateShipmentStatusSchema) {}

export const GenerateReconciliationSchema = z.object({
  carrierCode: z.string().trim().min(2).default('GHTK'),
});

export class GenerateReconciliationDto extends createZodDto(GenerateReconciliationSchema) {}

export const SettleReconciliationSchema = z.object({
  actualReceivedAmountMinor: z.number().int().nonnegative({
    message: 'Số tiền thực tế nhận được phải lớn hơn hoặc bằng 0',
  }),
  bankTransferReference: z.string().trim().min(3, {
    message: 'Mã tham chiếu chuyển khoản ngân hàng phải có ít nhất 3 ký tự',
  }),
  notes: z.string().trim().max(500).optional(),
});

export class SettleReconciliationDto extends createZodDto(SettleReconciliationSchema) {}

export const ListShipmentsQuerySchema = z.object({
  status: ShippingStatusEnum.optional(),
  orderCode: z.string().optional(),
  carrierCode: z.string().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export class ListShipmentsQueryDto extends createZodDto(ListShipmentsQuerySchema) {}

export const ReviewCancelRequestSchema = z.object({
  approved: z.boolean(),
  rejectionReason: z.string().trim().max(300).optional(),
  /** Only read when `approved` and no buyer request is pending: the shop's own reason. */
  cancelReason: z.string().trim().max(300).optional(),
});

export class ReviewCancelRequestDto extends createZodDto(ReviewCancelRequestSchema) {}
