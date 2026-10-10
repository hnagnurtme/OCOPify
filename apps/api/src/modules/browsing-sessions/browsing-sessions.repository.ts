import { Injectable } from '@nestjs/common';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';

import type { Tx } from '@/core/database/drizzle.module.js';
import { browsingSessions } from '@/core/database/schema/index.js';

import type { BrowsingSessionRecord } from './browsing-session.types.js';

@Injectable()
export class BrowsingSessionsRepository {
  /**
   * Tra cứu phiên hoạt động theo token hash
   * Phiên phải chưa bị revoked và expires_at > now()
   */
  async findActiveByTokenHash(tx: Tx, tokenHash: string): Promise<BrowsingSessionRecord | null> {
    const rows = await tx
      .select({
        id: browsingSessions.id,
        tokenHash: browsingSessions.tokenHash,
        createdAt: browsingSessions.createdAt,
        expiresAt: browsingSessions.expiresAt,
        revokedAt: browsingSessions.revokedAt,
        updatedAt: browsingSessions.updatedAt,
      })
      .from(browsingSessions)
      .where(
        and(
          eq(browsingSessions.tokenHash, tokenHash),
          isNull(browsingSessions.revokedAt),
          gt(browsingSessions.expiresAt, sql`now()`),
        ),
      )
      .limit(1);
    const first = rows[0];
    return first ?? null;
  }

  /** Tạo phiên duyệt web mới với TTL tính trực tiếp từ đồng hồ PostgreSQL (NOW() + interval) */
  async create(
    tx: Tx,
    tokenHash: string,
    ttlDays = 30,
  ): Promise<{ id: string; createdAt: Date; expiresAt: Date }> {
    const rows = await tx
      .insert(browsingSessions)
      .values({
        tokenHash,
        expiresAt: sql`now() + (${ttlDays} * interval '1 day')`,
      })
      .returning({
        id: browsingSessions.id,
        createdAt: browsingSessions.createdAt,
        expiresAt: browsingSessions.expiresAt,
      });
    const first = rows[0];
    if (first === undefined) {
      throw new Error('Failed to create browsing session');
    }
    return first;
  }

  /** Thu hồi phiên (đánh dấu revoked_at = now()). */
  async revokeByTokenHash(tx: Tx, tokenHash: string): Promise<string | null> {
    const rows = await tx
      .update(browsingSessions)
      .set({
        revokedAt: sql`now()`,
      })
      .where(and(eq(browsingSessions.tokenHash, tokenHash), isNull(browsingSessions.revokedAt)))
      .returning({
        id: browsingSessions.id,
      });
    const first = rows[0];
    return first?.id ?? null;
  }
}
