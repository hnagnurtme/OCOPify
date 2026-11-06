import { Module } from '@nestjs/common';

/**
 * Kế toán Sàn (finance desk) surface (plan/10, DR-0043). Registered empty so the desk lane adds
 * controllers and providers here without touching `app.module.ts`.
 */
@Module({})
export class AdminFinanceModule {}
