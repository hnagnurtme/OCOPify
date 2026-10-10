import { createHash, randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { AppConfig } from '@/config/index.js';
import { TransactionManager } from '@/core/database/transaction.manager.js';

import {
  BrowsingSessionActionResult,
  type BrowsingSessionMetadata,
  type BrowsingSessionRecord,
} from './browsing-session.types.js';
import { BrowsingSessionsRepository } from './browsing-sessions.repository.js';

const SESSION_ABSOLUTE_TTL_DAYS = 30;
const TOKEN_RANDOM_BYTES = 32;

@Injectable()
export class BrowsingSessionsService {
  constructor(
    @Inject(TransactionManager) private readonly txManager: TransactionManager,
    @Inject(BrowsingSessionsRepository) private readonly repository: BrowsingSessionsRepository,
    @Inject(AppConfig) private readonly config: AppConfig,
  ) {}

  /** Tra cứu phiên hoạt động theo rawToken (chưa bị thu hồi và còn hạn) */
  async findActiveSession(rawToken: string): Promise<BrowsingSessionRecord | null> {
    if (!rawToken || rawToken.trim().length === 0) return null;
    const tokenHash = this.hashToken(rawToken);
    return this.txManager.run(
      { accessMode: 'admin', reason: 'lookup-browsing-session' },
      async (tx) => this.repository.findActiveByTokenHash(tx, tokenHash),
    );
  }

  /** Tái sử dụng phiên hiện tại (nếu cookie hợp lệ và còn hạn) hoặc tạo phiên mới */
  async resolveOrCreateSession(
    rawToken?: string,
  ): Promise<BrowsingSessionActionResult<BrowsingSessionMetadata>> {
    // 1. Nếu có rawToken từ cookie, kiểm tra tra cứu phiên trong DB
    if (rawToken && rawToken.trim().length > 0) {
      const existing = await this.findActiveSession(rawToken);
      if (existing) {
        // Tái sử dụng (Reuse): Giữ nguyên hạn 30 ngày theo DB, tính thời gian cookie còn lại
        const nowMs = Date.now();
        const maxAgeMs = Math.max(0, existing.expiresAt.getTime() - nowMs);
        const cookieName = this.config.cookie.browsingSessionName;
        return new BrowsingSessionActionResult<BrowsingSessionMetadata>(
          {
            id: existing.id,
            expiresAt: existing.expiresAt.toISOString(),
          },
          {
            name: cookieName,
            value: rawToken,
            maxAgeMs,
            path: '/',
            httpOnly: true,
          },
          undefined,
          false, // reuse -> HTTP 200
        );
      }
    }
    // 2. Chưa có cookie hoặc cookie không hợp lệ/hết hạn/bị revoke -> Tạo mới (Create)
    const newRawToken = randomBytes(TOKEN_RANDOM_BYTES).toString('hex');
    const tokenHash = this.hashToken(newRawToken);
    const created = await this.txManager.run(
      { accessMode: 'admin', reason: 'create-browsing-session' },
      async (tx) => this.repository.create(tx, tokenHash, SESSION_ABSOLUTE_TTL_DAYS),
    );
    const cookieName = this.config.cookie.browsingSessionName;
    const nowMs = Date.now();
    const maxAgeMs = Math.max(0, created.expiresAt.getTime() - nowMs);
    return new BrowsingSessionActionResult<BrowsingSessionMetadata>(
      {
        id: created.id,
        expiresAt: created.expiresAt.toISOString(),
      },
      {
        name: cookieName,
        value: newRawToken,
        maxAgeMs,
        path: '/',
        httpOnly: true,
      },
      undefined,
      true, // create -> HTTP 201 + Location
    );
  }

  /** Thu hồi phiên hiện tại và dọn dẹp Cookie */
  async revokeCurrentSession(rawToken?: string): Promise<BrowsingSessionActionResult<void>> {
    const cookieName = this.config.cookie.browsingSessionName;
    if (rawToken && rawToken.trim().length > 0) {
      await this.revokeSessionByToken(rawToken);
    }
    return new BrowsingSessionActionResult<void>(undefined, undefined, cookieName);
  }

  /** Thu hồi phiên duyệt web theo raw token trong DB */
  async revokeSessionByToken(rawToken?: string): Promise<void> {
    if (!rawToken || rawToken.trim().length === 0) return;
    const tokenHash = this.hashToken(rawToken);
    await this.txManager.run(
      { accessMode: 'admin', reason: 'revoke-browsing-session' },
      async (tx) => this.repository.revokeByTokenHash(tx, tokenHash),
    );
  }

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
}
