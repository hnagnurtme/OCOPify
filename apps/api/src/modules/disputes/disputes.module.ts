import { Module } from '@nestjs/common';

/**
 * Cán bộ Phân xử (dispute desk) surface (plan/10, DR-0043). Registered empty so the desk lane adds
 * controllers and providers here without touching `app.module.ts`.
 */
@Module({})
export class DisputesModule {}
