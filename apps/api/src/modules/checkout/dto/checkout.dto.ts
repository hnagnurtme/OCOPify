import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const CheckoutPaymentMethodEnum = z.enum(['VIETQR', 'VNPAY', 'MOMO', 'ZALOPAY', 'COD']);

export const PlaceOrderSchema = z.object({
  addressId: z.string().uuid({ message: 'addressId phải là định dạng UUID hợp lệ' }).optional(),
  paymentMethod: CheckoutPaymentMethodEnum.default('VIETQR'),
  buyerNote: z
    .string()
    .trim()
    .max(500, { message: 'Ghi chú đơn hàng không vượt quá 500 ký tự' })
    .optional(),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, { message: 'idempotencyKey phải có ít nhất 8 ký tự' })
    .max(128, { message: 'idempotencyKey không vượt quá 128 ký tự' }),
});

export class PlaceOrderDto extends createZodDto(PlaceOrderSchema) {}

export const SwitchPaymentMethodSchema = z.object({
  paymentMethod: CheckoutPaymentMethodEnum,
});

export class SwitchPaymentMethodDto extends createZodDto(SwitchPaymentMethodSchema) {}

export const CancelOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, { message: 'Lý do hủy đơn phải có ít nhất 3 ký tự' })
    .max(300, { message: 'Lý do hủy đơn không vượt quá 300 ký tự' })
    .optional(),
});

export class CancelOrderDto extends createZodDto(CancelOrderSchema) {}
