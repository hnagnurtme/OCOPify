import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { TransactionManager } from '@/core/database/transaction.manager.js';

export interface PurgeResult {
  deletedInteractions: number;
  deletedSessions: number;
}

const MIN_BATCH_SIZE = 1;
const MAX_BATCH_SIZE = 10_000;
const DEFAULT_BATCH_SIZE = 1_000;

@Injectable()
export class BrowsingSessionsPurgeService {
  private readonly logger = new Logger(BrowsingSessionsPurgeService.name);

  constructor(@Inject(TransactionManager) private readonly txManager: TransactionManager) {}

  /**
   * Gọi hàm stored function `public.purge_browsing_data(batch_size)` trong admin context.
   *
   * Giới hạn batch size từ 1 đến 10,000
   * Tự động trả về {0, 0} nếu có một tác vụ purge khác đang giữ khoá advisory lock.
   */
  async purge(batchSize = DEFAULT_BATCH_SIZE): Promise<PurgeResult> {
    const clampedBatchSize = Math.max(MIN_BATCH_SIZE, Math.min(MAX_BATCH_SIZE, batchSize));
    const result = await this.txManager.run(
      { accessMode: 'admin', reason: 'scheduled-purge-browsing-data' },
      async (tx) => {
        const queryResult = await tx.execute<{
          deleted_interactions: string | number;
          deleted_sessions: string | number;
        }>(sql`SELECT * FROM public.purge_browsing_data(${clampedBatchSize})`);
        const first =
          'rows' in queryResult && Array.isArray(queryResult.rows)
            ? queryResult.rows[0]
            : (
                queryResult as unknown as {
                  deleted_interactions: string | number;
                  deleted_sessions: string | number;
                }[]
              )[0];
        return {
          deletedInteractions: Number(first?.deleted_interactions ?? 0),
          deletedSessions: Number(first?.deleted_sessions ?? 0),
        };
      },
    );
    this.logger.log(
      `Dọn dẹp dữ liệu phiên duyệt web (batchSize=${String(clampedBatchSize)}): đã xóa ${String(result.deletedInteractions)} tương tác, ${String(result.deletedSessions)} phiên.`,
    );
    return result;
  }
}
